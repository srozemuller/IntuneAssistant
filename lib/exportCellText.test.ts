// Run with `npm test`.
// One export cell on one line (#1487): a line break in a rule or description would split a CSV row. All data is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportCellText } from './exportCellText.ts';

test('null and undefined give an empty cell', () => {
    assert.equal(exportCellText(null), '');
    assert.equal(exportCellText(undefined), '');
});

test('CRLF, CR and LF each become one space', () => {
    assert.equal(exportCellText('(device.a -eq "x")\r\nor\r(device.b -eq "y")\nand'), '(device.a -eq "x") or (device.b -eq "y") and');
    assert.equal(exportCellText('a\n\nb'), 'a  b');
});

test('quotes, semicolons and other characters are kept', () => {
    assert.equal(exportCellText('  "quoted"; a\'b <c> & d  '), '  "quoted"; a\'b <c> & d  ');
    assert.equal(exportCellText(0), '0');
    assert.equal(exportCellText(false), 'false');
});
