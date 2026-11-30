<?php

namespace App\Services\Admin;

use App\Enums\StoreApplicationStatus;
use App\Models\Store;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use OpenSpout\Common\Entity\Cell;
use OpenSpout\Common\Entity\Cell\DateTimeCell;
use OpenSpout\Common\Entity\Cell\EmptyCell;
use OpenSpout\Common\Entity\Cell\NumericCell;
use OpenSpout\Common\Entity\Cell\StringCell;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Common\Entity\Style\Border;
use OpenSpout\Common\Entity\Style\BorderPart;
use OpenSpout\Common\Entity\Style\CellVerticalAlignment;
use OpenSpout\Common\Entity\Style\Style;
use OpenSpout\Writer\AutoFilter;
use OpenSpout\Writer\XLSX\Entity\SheetView;
use OpenSpout\Writer\XLSX\Writer;

/**
 * The store-application list as a styled Excel sheet. Text typed by owners is always written as a
 * string cell, never through Cell::fromValue(), which would turn a leading "=" into a live formula
 * (KNOWN-PROBLEMS P9).
 */
class StoreApplicationExport
{
    /** Header => column width, in sheet order. */
    private const COLUMNS = [
        'Store ID' => 9, 'Store' => 30, 'Status' => 18, 'Listed for shoppers' => 12, 'Owner' => 24,
        'Owner email' => 30, 'Owner mobile' => 16, 'Barangay' => 20, 'City' => 18,
        'Submitted' => 22, 'Reviewed' => 22, 'Reviewed by' => 22, 'Reason' => 60,
    ];

    private const HEADER_ROW = 4;

    /** The console's status words and tag colours (apps/admin tokens.css, light): [label, fill, ink]. */
    private const STATUS = [
        'pending_review' => ['Waiting review', 'FFF0D6', '714C14'],
        'changes_requested' => ['Changes requested', 'FFF0D6', '714C14'],
        'approved' => ['Approved', 'E4EFEB', '00685A'],
        'rejected' => ['Rejected', 'FDEBEC', 'B3261E'],
        'draft' => ['Draft', 'F3EDE6', '4D5756'],
        'inactive' => ['Inactive', 'F3EDE6', '4D5756'],
    ];

    public static function label(StoreApplicationStatus $status): string
    {
        return self::STATUS[$status->value][0];
    }

    /** @param  Builder<Store>  $query */
    public function write(Builder $query, string $title, string $path): void
    {
        $writer = new Writer;
        $writer->openToFile($path);
        $sheet = $writer->getCurrentSheet();
        $sheet->setName('Store applications');
        $sheet->setSheetView((new SheetView)->setFreezeRow(self::HEADER_ROW + 1));
        foreach (array_values(self::COLUMNS) as $i => $width) {
            $sheet->setColumnWidth($width, $i + 1);
        }

        $writer->addRow(new Row([new StringCell($title, null)], (new Style)->setFontBold()->setFontSize(14)));
        $writer->addRow(new Row([new StringCell('Exported '.now('Asia/Manila')->format('j M Y, g:i A').' Manila time', null)], (new Style)->setFontColor('4D5756')));
        $writer->addRow(new Row([]));
        $header = (new Style)->setFontBold()->setFontColor('FFFFFF')->setBackgroundColor('00685A')
            ->setBorder(new Border(new BorderPart(Border::BOTTOM, '004D43', Border::WIDTH_MEDIUM)));
        $writer->addRow(new Row(array_map(fn (string $name) => new StringCell($name, null), array_keys(self::COLUMNS)), $header));

        $date = (new Style)->setFormat('d mmm yyyy, h:mm AM/PM');
        $wrap = (new Style)->setShouldWrapText();
        $band = (new Style)->setBackgroundColor('FAF4F1')->setCellVerticalAlignment(CellVerticalAlignment::TOP);
        $plain = (new Style)->setCellVerticalAlignment(CellVerticalAlignment::TOP);
        $rows = 0;
        foreach ($query->lazy(200) as $store) {
            /** @var Store $store */
            [$label, $fill, $ink] = self::STATUS[$store->application_status->value];
            $owner = $store->owner?->user;
            $writer->addRow(new Row([
                new NumericCell($store->id, null),
                $this->text($store->name),
                new StringCell($label, (new Style)->setFontBold()->setFontColor($ink)->setBackgroundColor($fill)),
                new StringCell($store->listing_status->value === 'active' ? 'Yes' : 'No', null),
                $this->text($owner?->name),
                $this->text($owner?->email),
                $this->text($owner?->mobile_number),
                $this->text($store->barangay),
                $this->text($store->city),
                $this->date($store->submitted_at, $date),
                $this->date($store->reviewed_at, $date),
                $this->text($store->reviewer?->user?->name),
                $this->text($store->review_reason, $wrap),
            ], $rows % 2 ? $band : $plain));
            $rows++;
        }

        $sheet->setAutoFilter(new AutoFilter(0, self::HEADER_ROW, count(self::COLUMNS) - 1, self::HEADER_ROW + $rows));
        $writer->close();
    }

    private function text(?string $value, ?Style $style = null): Cell
    {
        return $value === null || $value === '' ? new EmptyCell(null, $style) : new StringCell($value, $style);
    }

    /** Excel has no time zones, so the cell holds Manila wall-clock time, which sorts and filters as a date. */
    private function date(?CarbonInterface $at, Style $style): Cell
    {
        return $at === null ? new EmptyCell(null, null) : new DateTimeCell($at->toImmutable()->setTimezone('Asia/Manila'), $style);
    }
}
