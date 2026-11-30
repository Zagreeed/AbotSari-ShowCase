<?php

namespace App\Services\Admin;

use Carbon\CarbonInterface;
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
 * A styled Excel workbook in the console's look (title, export time, teal header, banded rows, a
 * filter on every sheet). Every string goes in as a StringCell, never through Cell::fromValue(),
 * which would turn a leading "=" typed by an owner or shopper into a live formula (KNOWN-PROBLEMS P9).
 */
final class Sheet
{
    private Writer $writer;

    private bool $started = false;

    private int $header = 0;

    private int $columns = 0;

    private int $rows = 0;

    public function __construct(string $path)
    {
        $this->writer = new Writer;
        $this->writer->openToFile($path);
    }

    /**
     * Starts a sheet: the title, the export time, any note lines, then the header row frozen in place.
     *
     * @param  array<string, int>  $columns  header => column width, in order
     * @param  list<string>  $notes
     */
    public function begin(string $name, string $title, array $columns, array $notes = []): self
    {
        $this->filter();
        $sheet = $this->started ? $this->writer->addNewSheetAndMakeItCurrent() : $this->writer->getCurrentSheet();
        $this->started = true;
        $sheet->setName($name);
        foreach (array_values($columns) as $i => $width) {
            $sheet->setColumnWidth($width, $i + 1);
        }
        $muted = (new Style)->setFontColor('4D5756');
        $this->writer->addRow(new Row([new StringCell($title, null)], (new Style)->setFontBold()->setFontSize(14)));
        $this->writer->addRow(new Row([new StringCell('Exported '.now('Asia/Manila')->format('j M Y, g:i A').' Manila time', null)], $muted));
        foreach ($notes as $note) {
            $this->writer->addRow(new Row([new StringCell($note, null)], $muted));
        }
        $this->writer->addRow(new Row([]));
        $this->header = 4 + count($notes);
        $sheet->setSheetView((new SheetView)->setFreezeRow($this->header + 1));
        $this->writer->addRow(new Row(
            array_map(fn (string $name) => new StringCell($name, null), array_keys($columns)),
            (new Style)->setFontBold()->setFontColor('FFFFFF')->setBackgroundColor('00685A')
                ->setBorder(new Border(new BorderPart(Border::BOTTOM, '004D43', Border::WIDTH_MEDIUM))),
        ));
        $this->columns = count($columns);
        $this->rows = 0;

        return $this;
    }

    /** @param  list<string|int|float|CarbonInterface|null>  $values */
    public function row(array $values): void
    {
        $style = $this->rows % 2
            ? (new Style)->setBackgroundColor('FAF4F1')->setCellVerticalAlignment(CellVerticalAlignment::TOP)
            : (new Style)->setCellVerticalAlignment(CellVerticalAlignment::TOP);
        $this->writer->addRow(new Row(array_map(fn ($value): Cell => $this->cell($value), $values), $style));
        $this->rows++;
    }

    public function close(): void
    {
        $this->filter();
        $this->writer->close();
    }

    private function filter(): void
    {
        if ($this->started) {
            $this->writer->getCurrentSheet()->setAutoFilter(new AutoFilter(0, $this->header, $this->columns - 1, $this->header + $this->rows));
        }
    }

    /** Excel has no time zones, so a date cell holds Manila wall-clock time, which sorts and filters as a date. */
    private function cell(string|int|float|CarbonInterface|null $value): Cell
    {
        return match (true) {
            $value === null, $value === '' => new EmptyCell(null, null),
            is_string($value) => new StringCell($value, null),
            $value instanceof CarbonInterface => new DateTimeCell($value->toImmutable()->setTimezone('Asia/Manila'), (new Style)->setFormat('d mmm yyyy, h:mm AM/PM')),
            default => new NumericCell($value, null),
        };
    }
}
