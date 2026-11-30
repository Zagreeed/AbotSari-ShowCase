<?php

use App\Data\ReportDefinition;
use App\Enums\ReportFrequency;
use App\Enums\ReportStatus;
use App\Jobs\RenderReport;
use App\Models\AdminReport;
use App\Models\AdminReportSchedule;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\Store;
use App\Models\User;
use App\Notifications\ReportReady;
use App\Services\Admin\Reports\ReportCatalogue;
use App\Services\Admin\Reports\ReportDocument;
use App\Services\Admin\Reports\ReportService;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Spatie\LaravelPdf\Facades\Pdf;

uses(RefreshDatabase::class);

beforeEach(function () {
    // Sat 31 Oct 2026, 9:42 AM in Manila.
    $this->travelTo(CarbonImmutable::parse('2026-10-31 01:42', 'UTC'));
    $this->admin = administrator(['first_name' => 'Liza', 'last_name' => 'Manalo']);
    $this->token = adminToken($this->admin);
});

/** Requests as the token's administrator; the guard forgets whoever the last request was. */
function rpAs($test, string $token)
{
    app('auth')->forgetGuards();

    return $test->withToken($token);
}

function rpSend($test, string $method, string $path, array $body = [], ?string $token = null, ?string $key = null)
{
    return rpAs($test, $token ?? $test->token)->withHeader('Idempotency-Key', $key ?? (string) Str::uuid())->json($method, "/api/v1/admin/{$path}", $body);
}

function rpDraft($test, string $template = 'net', ?string $token = null): array
{
    return rpSend($test, 'POST', 'reports', ['title' => 'October 2026 network summary', 'template' => $template], $token)->assertCreated()->json('data');
}

/** @param  list<string>  $sections */
function rpDefinition(array $sections, string $audience = 'internal', array $extra = []): array
{
    return [
        'period' => ['preset' => 'custom', 'from' => '2026-10-01', 'to' => '2026-10-30'],
        'compare' => true,
        'area' => null,
        'audience' => $audience,
        'show_store_names' => true,
        'confidential' => false,
        'sections' => array_map(fn (string $key): array => ['key' => $key, 'on' => true, 'format' => null], $sections),
        ...$extra,
    ];
}

function rpBooking(Store $store, string $at, array $attributes = []): Booking
{
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();

    return Booking::factory()->create(['store_id' => $store->id, 'shopper_profile_id' => $shopper->shopperProfile->id, 'created_at' => CarbonImmutable::parse($at, 'Asia/Manila')->utc(), ...$attributes]);
}

it('keeps reports behind the administrator gate and lists every section and template', function () {
    $this->getJson('/api/v1/admin/reports/catalogue')->assertUnauthorized();
    $shopper = User::factory()->shopper()->create();
    rpAs($this, $shopper->createToken('t')->plainTextToken)->getJson('/api/v1/admin/reports')->assertForbidden();

    $catalogue = rpAs($this, $this->token)->getJson('/api/v1/admin/reports/catalogue')->assertOk()->json('data');

    expect(array_column($catalogue['sections'], 'key'))->toBe(array_keys(ReportCatalogue::SECTIONS))
        ->and(collect($catalogue['sections'])->where('orientation', 'landscape')->count())->toBe(10)
        ->and(collect($catalogue['sections'])->firstWhere('key', 'audit_extract')['audiences'])->toBe(['internal'])
        ->and(array_column($catalogue['templates'], 'key'))->toBe(['exec', 'net', 'money', 'blank'])
        ->and(collect($catalogue['templates'])->firstWhere('key', 'exec')['landscape_pages'])->toBe(3);
});

it('creates a draft from a template once per key, and keeps drafts to their author', function () {
    $key = (string) Str::uuid();
    $first = rpSend($this, 'POST', 'reports', ['title' => 'Q4 network', 'template' => 'exec'], key: $key)->assertCreated()->json('data');
    $again = rpSend($this, 'POST', 'reports', ['title' => 'Q4 network', 'template' => 'exec'], key: $key)->assertCreated()->json('data');

    expect($again['id'])->toBe($first['id'])
        ->and($first['status'])->toBe('draft')
        ->and($first['step'])->toBe(2)
        ->and($first['definition']['audience'])->toBe('partner')
        ->and(array_column($first['definition']['sections'], 'key'))->toBe(ReportCatalogue::TEMPLATES['exec']['sections'])
        ->and(AdminReport::count())->toBe(1)
        ->and(AuditLog::where('action', 'report.created')->count())->toBe(1);

    $other = adminToken(administrator());
    rpAs($this, $other)->getJson("/api/v1/admin/reports/{$first['id']}")->assertForbidden();
    rpAs($this, $other)->getJson("/api/v1/admin/reports/{$first['id']}/preview")->assertForbidden();
    rpAs($this, $other)->getJson('/api/v1/admin/reports?status=draft')->assertOk()->assertJsonCount(0, 'data');
    rpAs($this, $this->token)->getJson('/api/v1/admin/reports?status=draft')->assertOk()->assertJsonCount(1, 'data');
    rpAs($this, $this->token)->getJson('/api/v1/admin/reports')->assertOk()->assertJsonCount(0, 'data');
});

it('saves a draft whole, and refuses a section the reader may not get', function () {
    $draft = rpDraft($this);

    $saved = rpAs($this, $this->token)->patchJson("/api/v1/admin/reports/{$draft['id']}", [
        'step' => 3,
        'title' => 'Lahug capacity',
        'definition' => rpDefinition(['cover', 'store_league'], 'investor', ['show_store_names' => true, 'sections' => [['key' => 'cover', 'on' => true], ['key' => 'audit_extract', 'on' => false]]]),
    ])->assertOk()->json('data');

    // Investors never see store names; an unticked section the reader can't get is fine.
    expect($saved['title'])->toBe('Lahug capacity')
        ->and($saved['step'])->toBe(3)
        ->and($saved['definition']['show_store_names'])->toBeFalse();

    rpAs($this, $this->token)->patchJson("/api/v1/admin/reports/{$draft['id']}", ['definition' => rpDefinition(['cover', 'audit_extract'], 'partner')])
        ->assertUnprocessable()->assertJsonValidationErrors('definition.sections.1.key');
    rpAs($this, $this->token)->patchJson("/api/v1/admin/reports/{$draft['id']}", ['definition' => rpDefinition(['cover', 'store_league'], 'investor')])
        ->assertUnprocessable()->assertJsonValidationErrors('definition.sections.1.key');
    rpAs($this, $this->token)->patchJson("/api/v1/admin/reports/{$draft['id']}", ['definition' => rpDefinition(['nope'])])
        ->assertUnprocessable()->assertJsonValidationErrors('definition.sections.0.key');
    rpAs($this, $this->token)->patchJson("/api/v1/admin/reports/{$draft['id']}", ['definition' => [...rpDefinition(['cover']), 'sections' => [['on' => true]]]])
        ->assertUnprocessable()->assertJsonValidationErrors('definition.sections.0.key');
    rpAs($this, $this->token)->patchJson("/api/v1/admin/reports/{$draft['id']}", ['definition' => array_diff_key(rpDefinition(['cover']), ['audience' => 1])])
        ->assertUnprocessable()->assertJsonValidationErrors('definition.audience');
    rpAs($this, $this->token)->patchJson("/api/v1/admin/reports/{$draft['id']}", ['definition' => [...rpDefinition(['cover']), 'period' => ['preset' => 'custom', 'from' => '2025-01-01', 'to' => '2026-10-30']]])
        ->assertUnprocessable()->assertJsonValidationErrors('definition.period.to');
});

it('previews the pages as they print: escaped text, hidden store names, landscape sheets', function () {
    $store = Store::factory()->create(['name' => '<script>alert(1)</script> Sari-Sari', 'latitude' => 10.3157, 'longitude' => 123.8854]);
    rpBooking($store, '2026-10-12 15:10');
    rpBooking($store, '2026-10-13 09:05');
    $draft = rpDraft($this);
    rpAs($this, $this->token)->patchJson("/api/v1/admin/reports/{$draft['id']}", ['definition' => rpDefinition(['cover', 'contents', 'store_league', 'booking_heatmap', 'parcel_space'])])->assertOk();

    $preview = rpAs($this, $this->token)->getJson("/api/v1/admin/reports/{$draft['id']}/preview")->assertOk()->json('data');

    expect($preview['html'])->not->toContain('<script>alert(1)</script>')
        ->and($preview['html'])->toContain('&lt;script&gt;alert(1)&lt;/script&gt; Sari-Sari')
        ->and(substr_count($preview['html'], '<section class="sheet'))->toBe(count($preview['pages']))
        ->and(array_column($preview['pages'], 'orientation'))->toBe(['portrait', 'portrait', 'landscape', 'landscape', 'portrait'])
        ->and($preview['period'])->toBe(['from' => '2026-10-01', 'to' => '2026-10-30']);

    rpAs($this, $this->token)->patchJson("/api/v1/admin/reports/{$draft['id']}", ['definition' => rpDefinition(['cover', 'store_league'], 'internal', ['show_store_names' => false])])->assertOk();
    $hidden = rpAs($this, $this->token)->getJson("/api/v1/admin/reports/{$draft['id']}/preview")->assertOk()->json('data.html');

    expect($hidden)->not->toContain('Sari-Sari')->and($hidden)->toContain('Store 1');
});

it('pages a long store table across landscape sheets and numbers the contents', function () {
    Store::factory()->count(40)->create(['latitude' => 10.3157, 'longitude' => 123.8854]);
    $draft = rpDraft($this);
    rpAs($this, $this->token)->patchJson("/api/v1/admin/reports/{$draft['id']}", ['definition' => rpDefinition(['cover', 'contents', 'store_league', 'methodology'])])->assertOk();

    $preview = rpAs($this, $this->token)->getJson("/api/v1/admin/reports/{$draft['id']}/preview")->assertOk()->json('data');

    // 40 stores at 18 rows a landscape page: 3 pages.
    expect(array_column($preview['pages'], 'section'))->toBe(['cover', 'contents', 'store_league', 'store_league', 'store_league', 'methodology'])
        ->and($preview['html'])->toContain('Stores 37 to 40 of 40')
        ->and($preview['html'])->toContain('href="#page-6"');
});

it('builds the PDF in the background, keeps the summary, and audits each download', function () {
    Pdf::fake();
    $store = Store::factory()->create(['latitude' => 10.3157, 'longitude' => 123.8854]);
    rpBooking($store, '2026-10-20 10:00');
    $draft = rpDraft($this);
    rpAs($this, $this->token)->patchJson("/api/v1/admin/reports/{$draft['id']}", ['definition' => rpDefinition(['cover', 'key_numbers', 'booking_demand'])])->assertOk();

    // The queue runs inline in tests, so the report is ready when the call returns.
    rpSend($this, 'POST', "reports/{$draft['id']}/generate")->assertOk();
    $report = rpAs($this, $this->token)->getJson("/api/v1/admin/reports/{$draft['id']}")->assertOk()->json('data');

    expect($report['status'])->toBe('ready')
        // Cover, key numbers, the demand chart and two pages of its daily table.
        ->and($report['pages'])->toBe(5)
        ->and($report['period'])->toBe(['from' => '2026-10-01', 'to' => '2026-10-30'])
        ->and($report['summary'])->toContain('Bookings: 1')
        ->and($report['size_bytes'])->toBeGreaterThan(0)
        ->and(AuditLog::where('action', 'report.generated')->where('actor_user_id', $this->admin->id)->exists())->toBeTrue();

    // A built report is shared with head office and can't be edited or deleted.
    $other = adminToken(administrator());
    rpAs($this, $other)->get("/api/v1/admin/reports/{$draft['id']}/pdf")->assertOk();
    rpAs($this, $other)->getJson('/api/v1/admin/reports')->assertOk()->assertJsonCount(1, 'data');
    rpAs($this, $this->token)->patchJson("/api/v1/admin/reports/{$draft['id']}", ['title' => 'x'])->assertForbidden();
    rpAs($this, $this->token)->deleteJson("/api/v1/admin/reports/{$draft['id']}")->assertForbidden();
    expect(AuditLog::where('action', 'report.downloaded')->count())->toBe(1);
});

it('refuses to build a section the reader may not get, and logs the refusal', function () {
    $draft = rpDraft($this);
    AdminReport::find($draft['id'])->update(['definition' => rpDefinition(['cover', 'audit_extract'], 'partner')]);

    rpSend($this, 'POST', "reports/{$draft['id']}/generate")->assertUnprocessable()->assertJsonPath('errors.domain.0', 'REPORT_SECTION_NOT_ALLOWED');

    expect(AdminReport::find($draft['id'])->status)->toBe(ReportStatus::Draft)
        ->and(AuditLog::where('action', 'report.generated')->where('outcome', 'refused')->count())->toBe(1);
});

it('marks a failed build failed, keeps its settings, and lets the author edit and retry it', function () {
    $draft = rpDraft($this);
    $report = AdminReport::find($draft['id']);
    $report->update(['status' => ReportStatus::Building, 'period_from' => '2026-10-01', 'period_to' => '2026-10-30']);

    (new RenderReport($report->id))->failed(new RuntimeException('Chrome crashed'));
    $failed = rpAs($this, $this->token)->getJson("/api/v1/admin/reports/{$report->id}")->assertOk()->json('data');

    expect($failed['status'])->toBe('failed')
        ->and($failed['error'])->toBe('The PDF couldn\'t be made. Your sections, notes and settings are kept.')
        ->and($failed['definition']['sections'])->toHaveCount(count(ReportCatalogue::TEMPLATES['net']['sections']));

    $edited = rpAs($this, $this->token)->patchJson("/api/v1/admin/reports/{$report->id}", ['step' => 3])->assertOk()->json('data');
    expect($edited['status'])->toBe('draft')->and($edited['period'])->toBeNull()->and($edited['error'])->toBeNull();

    rpAs($this, $this->token)->deleteJson("/api/v1/admin/reports/{$report->id}")->assertNoContent();
    expect(AdminReport::count())->toBe(0);
});

it('works out a schedule\'s next run across weeks, month ends and quarters', function () {
    $at = fn (string $manila) => CarbonImmutable::parse($manila, 'Asia/Manila');
    $next = fn (ReportFrequency $f, int $day, string $time, string $after) => ReportService::nextRun($f, $day, $time, $at($after))->timezone('Asia/Manila')->format('Y-m-d H:i');

    expect($next(ReportFrequency::Monthly, 1, '08:00', '2026-10-31 09:42'))->toBe('2026-11-01 08:00')
        ->and($next(ReportFrequency::Monthly, 1, '08:00', '2026-11-01 07:59'))->toBe('2026-11-01 08:00')
        ->and($next(ReportFrequency::Monthly, 28, '23:30', '2027-01-29 00:00'))->toBe('2027-02-28 23:30')
        ->and($next(ReportFrequency::Weekly, 1, '07:00', '2026-10-31 09:42'))->toBe('2026-11-02 07:00')
        ->and($next(ReportFrequency::Weekly, 6, '07:00', '2026-10-31 06:00'))->toBe('2026-10-31 07:00')
        ->and($next(ReportFrequency::Quarterly, 2, '08:00', '2026-10-31 09:42'))->toBe('2027-01-02 08:00')
        ->and($next(ReportFrequency::Quarterly, 2, '08:00', '2026-10-01 09:42'))->toBe('2026-10-02 08:00');
});

it('covers the period just ended for every preset', function () {
    $now = CarbonImmutable::parse('2026-11-01 08:00', 'Asia/Manila');
    $period = fn (string $preset) => ReportDefinition::fromArray(['period' => ['preset' => $preset]])->period($now);

    expect($period('this_month'))->toBe(['2026-11-01', '2026-11-01'])
        ->and($period('last_month'))->toBe(['2026-10-01', '2026-10-31'])
        ->and($period('last_quarter'))->toBe(['2026-07-01', '2026-09-30'])
        ->and($period('last_week'))->toBe(['2026-10-19', '2026-10-25']);
});

it('schedules a report, runs it when due, and mails a link to active recipients only', function () {
    Pdf::fake();
    Notification::fake();
    $colleague = administrator(['first_name' => 'Jun', 'last_name' => 'Abella']);
    $gone = administrator(['first_name' => 'Carmela', 'last_name' => 'Uy']);
    $draft = rpDraft($this, 'exec');

    $schedule = rpSend($this, 'POST', 'report-schedules', ['report_id' => $draft['id'], 'frequency' => 'monthly', 'day' => 1, 'time' => '08:00', 'recipients' => [$this->admin->id, $colleague->id, $gone->id]])
        ->assertCreated()->json('data');
    expect($schedule['next_run_at'])->toBe('2026-11-01T00:00:00+00:00')
        ->and(array_column($schedule['recipients'], 'name'))->toBe(['Liza Manalo', 'Jun Abella', 'Carmela Uy']);

    $gone->update(['is_active' => false]);
    expect(app(ReportService::class)->runDueSchedules())->toBe(0);
    $this->travelTo(CarbonImmutable::parse('2026-11-01 08:00', 'Asia/Manila'));
    $this->artisan('reports:run-schedules')->assertSuccessful();

    $made = AdminReport::query()->whereNotNull('schedule_id')->sole();
    expect($made->status)->toBe(ReportStatus::Ready)
        ->and($made->period_from->toDateString())->toBe('2026-10-01')
        ->and($made->period_to->toDateString())->toBe('2026-10-31')
        ->and(AdminReportSchedule::find($schedule['id'])->next_run_at->timezone('Asia/Manila')->format('Y-m-d H:i'))->toBe('2026-12-01 08:00')
        ->and(AuditLog::where('action', 'report.generated')->whereNull('actor_user_id')->exists())->toBeTrue();
    Notification::assertSentTo([$this->admin, $colleague], ReportReady::class, function (ReportReady $notice, array $channels, User $to) use ($made) {
        $mail = $notice->toMail($to);

        return $channels === ['mail'] && $mail->rawAttachments === [] && $mail->attachments === [] && str_ends_with($mail->actionUrl, "/reports/{$made->id}");
    });
    Notification::assertNotSentTo($gone, ReportReady::class);
    // Running again the same minute starts nothing new.
    expect(app(ReportService::class)->runDueSchedules())->toBe(0);
});

it('refuses a weekly schedule past Sunday and recipients who aren\'t administrators', function () {
    $draft = rpDraft($this);
    $shopper = User::factory()->shopper()->create();

    rpSend($this, 'POST', 'report-schedules', ['report_id' => $draft['id'], 'frequency' => 'weekly', 'day' => 9, 'time' => '08:00', 'recipients' => [$this->admin->id]])
        ->assertUnprocessable()->assertJsonValidationErrors('day');
    rpSend($this, 'POST', 'report-schedules', ['report_id' => $draft['id'], 'frequency' => 'monthly', 'day' => 1, 'time' => '08:00', 'recipients' => [$shopper->id]])
        ->assertUnprocessable()->assertJsonValidationErrors('recipients.0');

    $schedule = rpSend($this, 'POST', 'report-schedules', ['report_id' => $draft['id'], 'frequency' => 'monthly', 'day' => 1, 'time' => '08:00', 'recipients' => [$this->admin->id]])->assertCreated()->json('data');
    $paused = rpAs($this, $this->token)->patchJson("/api/v1/admin/report-schedules/{$schedule['id']}", ['active' => false])->assertOk()->json('data');
    expect($paused['active'])->toBeFalse();
    rpAs($this, $this->token)->getJson('/api/v1/admin/report-schedules/recipients')->assertOk()->assertJsonPath('data.0.name', 'Liza Manalo');
    rpAs($this, $this->token)->deleteJson("/api/v1/admin/report-schedules/{$schedule['id']}")->assertNoContent();
    expect(AuditLog::where('action', 'like', 'report_schedule.%')->orderBy('id')->pluck('action')->all())->toBe(['report_schedule.created', 'report_schedule.updated', 'report_schedule.deleted']);
});

it('pins Analytics views per administrator and starts a report from them', function () {
    $lahug = rpSend($this, 'POST', 'report-pins', ['section' => 'booking_demand', 'label' => 'Lahug, On-Demand only', 'scope' => ['types' => 'on_demand']])->assertCreated()->json('data');
    $finding = rpSend($this, 'POST', 'report-pins', ['section' => 'findings', 'label' => '6 stores near full', 'finding' => 'near_full', 'note' => ['headline' => 'Six stores are almost always full', 'recommendation' => 'Recruit 3 stores']])->assertCreated()->json('data');
    $theirs = rpSend($this, 'POST', 'report-pins', ['section' => 'parcel_space', 'label' => 'Theirs'], adminToken(administrator()))->assertCreated()->json('data');

    rpAs($this, $this->token)->getJson('/api/v1/admin/report-pins')->assertOk()->assertJsonCount(2, 'data');
    rpAs($this, $this->token)->deleteJson("/api/v1/admin/report-pins/{$theirs['id']}")->assertNotFound();
    rpSend($this, 'POST', 'report-pins', ['section' => 'cover', 'label' => 'x'])->assertUnprocessable()->assertJsonValidationErrors('section');

    $report = rpSend($this, 'POST', 'reports', ['title' => 'From pins', 'template' => 'pinned', 'pin_ids' => [$lahug['id'], $finding['id'], $theirs['id']]])->assertCreated()->json('data');
    $sections = collect($report['definition']['sections'])->keyBy('key');

    expect($sections->keys()->all())->toBe(['cover', 'booking_demand', 'findings', 'methodology'])
        ->and($sections['booking_demand']['scope'])->toBe(['level' => null, 'area' => null, 'store_status' => null, 'shopper_status' => null, 'types' => 'on_demand'])
        ->and($sections['booking_demand']['label'])->toBe('Lahug, On-Demand only')
        ->and($sections['findings']['finding_notes'][0])->toBe(['finding' => 'near_full', 'headline' => 'Six stores are almost always full', 'why' => null, 'recommendation' => 'Recruit 3 stores']);
});

it('continues the Analytics view on screen as a report at the review step', function () {
    $report = rpSend($this, 'POST', 'reports', [
        'title' => 'Central Visayas, October 2026',
        'template' => 'view',
        'view' => ['sections' => ['area_map', 'booking_demand'], 'from' => '2026-10-01', 'to' => '2026-10-30', 'scope' => ['level' => 'region', 'area' => '700000000', 'types' => 'walk_in']],
    ])->assertCreated()->json('data');

    expect($report['step'])->toBe(4)
        ->and($report['definition']['area'])->toBe(['level' => 'region', 'code' => '700000000'])
        ->and($report['definition']['period'])->toBe(['preset' => 'custom', 'from' => '2026-10-01', 'to' => '2026-10-30'])
        ->and(array_column($report['definition']['sections'], 'key'))->toBe(['cover', 'area_map', 'booking_demand', 'methodology'])
        ->and($report['definition']['sections'][1]['scope'])->toBe(['level' => null, 'area' => null, 'store_status' => null, 'shopper_status' => null, 'types' => 'walk_in']);
});

it('prints mixed portrait and landscape pages with real Chrome, one sheet to a page', function () {
    $chrome = (string) env('LARAVEL_PDF_CHROME_BINARY', 'C:/Program Files/Google/Chrome/Application/chrome.exe');
    if (! is_file($chrome)) {
        $this->markTestSkipped('No Chrome binary here.');
    }
    config(['laravel-pdf.driver' => 'chrome', 'laravel-pdf.chrome.chrome_binary' => $chrome, 'laravel-pdf.chrome.operation_timeout' => 120000]);
    Store::factory()->count(3)->create(['latitude' => 10.3157, 'longitude' => 123.8854]);
    $report = AdminReport::create([
        'created_by_user_id' => $this->admin->id, 'title' => 'Every section', 'template' => 'blank', 'status' => ReportStatus::Draft,
        'definition' => rpDefinition(array_keys(ReportCatalogue::SECTIONS)),
    ]);

    $built = app(ReportDocument::class)->build($report);
    $pdf = Pdf::html($built['html'])->format('a4')->generatePdfContent();
    preg_match_all('/\/MediaBox\s*\[([^\]]+)\]/', $pdf, $boxes);
    $wide = count(array_filter($boxes[1], fn (string $box): bool => (float) preg_split('/\s+/', trim($box))[2] > 800));

    expect(preg_match_all('/\/Type\s*\/Page[^s]/', $pdf))->toBe(count($built['pages']))
        ->and($wide)->toBe(count(array_filter($built['pages'], fn (array $p): bool => $p['orientation'] === 'landscape')));
})->group('pdf-chrome');

it('answers a replayed build request with its first answer, and keeps other administrators out', function () {
    Pdf::fake();
    $draft = rpDraft($this);
    $key = (string) Str::uuid();

    rpSend($this, 'POST', "reports/{$draft['id']}/generate", key: $key)->assertOk();
    rpSend($this, 'POST', "reports/{$draft['id']}/generate", key: $key)->assertOk()->assertJsonPath('data.id', $draft['id']);
    rpSend($this, 'POST', "reports/{$draft['id']}/generate")->assertConflict()->assertJsonPath('errors.domain.0', 'REPORT_ALREADY_MADE');

    $other = adminToken(administrator());
    $theirs = rpDraft($this, 'exec', $other);
    rpAs($this, $this->token)->patchJson("/api/v1/admin/reports/{$theirs['id']}", ['step' => 3])->assertForbidden();
    rpAs($this, $this->token)->deleteJson("/api/v1/admin/reports/{$theirs['id']}")->assertForbidden();
    rpSend($this, 'POST', "reports/{$theirs['id']}/generate")->assertForbidden();
    rpAs($this, $this->token)->get("/api/v1/admin/reports/{$theirs['id']}/pdf")->assertForbidden();
    rpSend($this, 'POST', 'report-schedules', ['report_id' => $theirs['id'], 'frequency' => 'monthly', 'day' => 1, 'time' => '08:00', 'recipients' => [$this->admin->id]])
        ->assertNotFound()->assertJsonPath('errors.domain.0', 'REPORT_NOT_FOUND');
});

it('checks a view\'s span and place, and a pin\'s finding, before saving them', function () {
    rpSend($this, 'POST', 'reports', ['title' => 'Too long', 'template' => 'view', 'view' => ['sections' => ['area_map'], 'from' => '2025-01-01', 'to' => '2026-10-30']])
        ->assertUnprocessable()->assertJsonValidationErrors('view.to');
    rpSend($this, 'POST', 'reports', ['title' => 'Nowhere', 'template' => 'view', 'view' => ['sections' => ['area_map'], 'from' => '2026-10-01', 'to' => '2026-10-30', 'scope' => ['level' => 'region', 'area' => '9999999999']]])
        ->assertUnprocessable()->assertJsonValidationErrors('view.scope.area');
    rpSend($this, 'POST', 'report-pins', ['section' => 'parcel_space', 'label' => 'x', 'scope' => ['level' => 'city', 'area' => '0700000000']])
        ->assertUnprocessable()->assertJsonValidationErrors('scope.area');
    rpSend($this, 'POST', 'report-pins', ['section' => 'parcel_space', 'label' => 'x', 'finding' => 'near_full'])
        ->assertUnprocessable()->assertJsonValidationErrors('finding');
});

it('stops a schedule whose author is no longer active', function () {
    Pdf::fake();
    $draft = rpDraft($this);
    rpSend($this, 'POST', 'report-schedules', ['report_id' => $draft['id'], 'frequency' => 'monthly', 'day' => 1, 'time' => '08:00', 'recipients' => [$this->admin->id]])->assertCreated();
    $this->admin->update(['is_active' => false]);
    $this->travelTo(CarbonImmutable::parse('2026-11-01 08:00', 'Asia/Manila'));

    expect(app(ReportService::class)->runDueSchedules())->toBe(0)
        ->and(AdminReport::query()->whereNotNull('schedule_id')->exists())->toBeFalse();
});
