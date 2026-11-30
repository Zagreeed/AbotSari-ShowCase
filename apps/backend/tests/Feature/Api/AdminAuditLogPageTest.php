<?php

use App\Models\AuditLog;
use App\Models\CreditPlan;
use App\Models\PricingPolicy;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

function auditRow(array $attributes): AuditLog
{
    return AuditLog::create([
        'outcome' => 'success',
        'occurred_at' => now(),
        ...$attributes,
    ]);
}

function auditIds(TestResponse $response): array
{
    return collect($response->assertOk()->json('data'))->pluck('id')->sort()->values()->all();
}

it('filters the audit log by outcome, whose events, action prefixes and page', function () {
    $administrator = administrator();
    $token = adminToken($administrator);
    $shopper = User::factory()->shopper()->create();

    $ok = auditRow(['actor_user_id' => $administrator->id, 'action' => 'store_application.approved']);
    $failure = auditRow(['actor_user_id' => $shopper->id, 'action' => 'booking_qr.scanned', 'outcome' => 'failure']);
    $failed = auditRow(['actor_user_id' => $shopper->id, 'action' => 'account.verification.failed', 'outcome' => 'failed']);
    $refused = auditRow(['actor_user_id' => $administrator->id, 'action' => 'account.deactivated', 'outcome' => 'refused']);
    $system = auditRow(['actor_user_id' => null, 'action' => 'booking.expired']);
    // "_" is a LIKE wildcard; the store_application prefix must not match this.
    $lookalike = auditRow(['actor_user_id' => $administrator->id, 'action' => 'storeXapplication.approved']);

    $get = fn (string $query) => $this->withToken($token)->getJson('/api/v1/admin/audit-logs?'.$query);

    expect(auditIds($get('outcome=refused')))->toBe([$failure->id, $failed->id, $refused->id])
        ->and(auditIds($get('outcome=success')))->toBe([$ok->id, $system->id, $lookalike->id])
        ->and(auditIds($get('role=system')))->toBe([$system->id])
        ->and(auditIds($get('role=shopper')))->toBe([$failure->id, $failed->id])
        ->and(auditIds($get('type=store_application.,booking')))->toBe([$ok->id, $failure->id, $system->id]);

    $get('type=,%20')->assertUnprocessable()->assertJsonValidationErrors('type');
    $get('outcome=failure')->assertUnprocessable()->assertJsonValidationErrors('outcome');
    $get('role=owner')->assertUnprocessable()->assertJsonValidationErrors('role');

    $second = $get('per_page=4&page=2')->assertOk();
    expect($second->json('meta.current_page'))->toBe(2)
        ->and($second->json('data'))->toHaveCount(2);

    // System activity keeps its success-only rule under the same filters.
    expect(auditIds($this->withToken($token)->getJson('/api/v1/admin/system-activity?role=shopper')))->toBe([]);
});

it('names the actor and the subject without a query per row', function () {
    $administrator = administrator(['first_name' => 'Liza', 'last_name' => 'Manalo']);
    $token = adminToken($administrator);
    $store = Store::factory()->create(['name' => 'JM Sari-Sari']);
    $shopper = User::factory()->shopper()->create(['first_name' => 'Mia', 'last_name' => 'Reyes']);
    $plan = CreditPlan::factory()->create(['name' => 'Suki']);
    $plan->delete(); // a deleted plan still names its old rows
    $policy = PricingPolicy::current();

    foreach ([[Store::class, $store->id], [User::class, $shopper->id], [CreditPlan::class, $plan->id], [PricingPolicy::class, $policy->id]] as [$type, $id]) {
        auditRow(['actor_user_id' => $administrator->id, 'subject_type' => $type, 'subject_id' => $id, 'action' => 'test.labelled']);
    }

    DB::enableQueryLog();
    $rows = collect($this->withToken($token)->getJson('/api/v1/admin/audit-logs?type=test.')->assertOk()->json('data'));
    $queries = count(DB::getQueryLog());

    expect($rows->pluck('subject_label')->sort()->values()->all())
        ->toBe(['JM Sari-Sari', 'Mia Reyes', 'Suki', "Version {$policy->version}"])
        ->and($rows->first()['actor'])->toBe(['id' => $administrator->id, 'role' => 'administrator', 'name' => 'Liza Manalo'])
        // One morph type per query, plus the page, count, actor and auth lookups; never one per row.
        ->and($queries)->toBeLessThan(14);
});

it('records a refused administrator change with its code, and nothing for replays or reads', function () {
    $administrator = administrator();
    $token = adminToken($administrator);
    $other = administrator();

    // A malformed request id is dropped, not allowed to fail the insert.
    $this->withToken($token)->withHeaders(['Idempotency-Key' => 'off-other-admin', 'X-Request-Id' => str_repeat('x', 60)])
        ->postJson("/api/v1/admin/accounts/{$other->id}/deactivate", ['reason' => 'Left the team'])
        ->assertConflict();

    $row = AuditLog::where('outcome', 'refused')->sole();
    expect($row->action)->toBe('account.deactivated')
        ->and($row->actor_user_id)->toBe($administrator->id)
        ->and($row->subject_type)->toBe(User::class)
        ->and($row->subject_id)->toBe($other->id)
        ->and($row->metadata)->toMatchArray(['code' => 'ADMINISTRATOR_MANAGED_BY_CONSOLE', 'reason' => 'Left the team']);

    $listed = collect($this->withToken($token)->getJson('/api/v1/admin/audit-logs?outcome=refused')->assertOk()->json('data'))->sole();
    expect($listed['metadata']['code'])->toBe('ADMINISTRATOR_MANAGED_BY_CONSOLE')
        ->and($listed['subject_label'])->toBe($other->name);

    // A key reused for a different plan after it succeeded: an idempotency answer, not a refusal.
    $plan = ['code' => 'sakto', 'name' => 'Sakto', 'parcel_credits' => 20, 'price' => '180.00'];
    $this->withToken($token)->withHeader('Idempotency-Key', 'new-sakto')->postJson('/api/v1/admin/plans', $plan)->assertCreated();
    $this->withToken($token)->withHeader('Idempotency-Key', 'new-sakto')
        ->postJson('/api/v1/admin/plans', [...$plan, 'price' => '190.00'])
        ->assertConflict()->assertJsonPath('errors.domain.0', 'IDEMPOTENCY_CONFLICT');
    expect(AuditLog::where('outcome', 'refused')->count())->toBe(1);

    // A duplicate plan code is a refusal on create.
    CreditPlan::factory()->create(['code' => 'suki']);
    $this->withToken($token)->withHeader('Idempotency-Key', 'dup-suki')
        ->postJson('/api/v1/admin/plans', ['code' => 'suki', 'name' => 'Suki', 'parcel_credits' => 40, 'price' => '340.00'])
        ->assertConflict();
    expect(AuditLog::where('outcome', 'refused')->where('action', 'credit_plan.created')->value('metadata'))
        ->toMatchArray(['code' => 'CREDIT_PLAN_CODE_CONFLICT']);
});

it('ignores refusals outside the admin console', function () {
    $shopper = User::factory()->shopper()->create();
    $shopper->shopperProfile()->create();
    $before = AuditLog::where('outcome', 'refused')->count();

    $this->withToken($shopper->createToken('phone')->plainTextToken)
        ->getJson('/api/v1/admin/audit-logs')->assertForbidden();

    expect(AuditLog::where('outcome', 'refused')->count())->toBe($before);
});

it('names who saved each pricing policy version', function () {
    $administrator = administrator(['first_name' => 'Jun', 'last_name' => 'Abella']);
    $token = adminToken($administrator);
    $current = PricingPolicy::current();
    PricingPolicy::create([
        ...collect($current->getAttributes())->except(['id', 'created_at'])->all(),
        'version' => $current->version + 1,
        'reason' => 'Welcome credits up for launch',
        'actor_user_id' => $administrator->id,
    ]);

    $this->withToken($token)->getJson('/api/v1/admin/pricing-policy')
        ->assertOk()->assertJsonPath('data.actor_name', 'Jun Abella');
    $versions = collect($this->withToken($token)->getJson('/api/v1/admin/pricing-policy/versions')->assertOk()->json('data'));
    expect($versions->first()['actor_name'])->toBe('Jun Abella')
        ->and($versions->firstWhere('version', 1)['actor_name'])->toBeNull();
});

it('records what a plan edit changed', function () {
    $administrator = administrator();
    $token = adminToken($administrator);
    $plan = CreditPlan::factory()->create(['name' => 'Suki', 'parcel_credits' => 40, 'price' => '340.00']);

    $this->withToken($token)->patchJson("/api/v1/admin/plans/{$plan->id}", ['name' => 'Suki', 'price' => '320.00'])->assertOk();

    expect(AuditLog::where('action', 'credit_plan.updated')->sole()->metadata)
        ->toBe(['before' => ['price' => '340.00'], 'after' => ['price' => '320.00']]);
});
