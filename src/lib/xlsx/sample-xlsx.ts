import PizZip from "pizzip";

const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
</Types>`.replace(
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"
);

const RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const WORKBOOK_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`;

const WORKBOOK_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Form User" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="3">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FF1E1B4B"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E1B4B"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;

const SHARED_STRINGS = [
  "FORMULIR PERGANTIAN USER ID ADMINISTRATOR DWH",
  "Keterangan",
  "Data Isian",
  "Kabupaten / Kota",
  "{{Kab_Kota}}",
  "Nama Instansi",
  "{{nama_instansi}}",
  "Nama Pejabat Terdahulu",
  "{{nama_pejabat_terdahulu}}",
  "Jabatan Pejabat Terdahulu",
  "{{jabatan_pejabat_terdahulu}}",
  "Nama Pejabat Terbaru",
  "{{nama_pejabat_terbaru}}",
  "Jabatan Pejabat Terbaru",
  "{{jabatan_pejabat_terbaru}}",
  "NIP User Baru",
  "{{nip_user}}",
  "Email User Baru",
  "{{email_user}}",
  "Nomor HP / WA",
  "{{no_hp}}",
];

function buildSharedStringsXml(): string {
  const items = SHARED_STRINGS.map(
    (s) => `<si><t xml:space="preserve">${s}</t></si>`
  ).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${SHARED_STRINGS.length}" uniqueCount="${SHARED_STRINGS.length}">
  ${items}
</sst>`;
}

const SHEET1_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
    <col min="1" max="1" width="32" customWidth="1"/>
    <col min="2" max="2" width="48" customWidth="1"/>
  </cols>
  <sheetData>
    <row r="1" ht="28" customHeight="1">
      <c r="A1" t="s" s="1"><v>0</v></c>
    </row>
    <row r="3" ht="24" customHeight="1">
      <c r="A3" t="s" s="2"><v>1</v></c>
      <c r="B3" t="s" s="2"><v>2</v></c>
    </row>
    <row r="4" ht="22" customHeight="1"><c r="A4" t="s" s="3"><v>3</v></c><c r="B4" t="s" s="4"><v>4</v></c></row>
    <row r="5" ht="22" customHeight="1"><c r="A5" t="s" s="3"><v>5</v></c><c r="B5" t="s" s="4"><v>6</v></c></row>
    <row r="6" ht="22" customHeight="1"><c r="A6" t="s" s="3"><v>7</v></c><c r="B6" t="s" s="4"><v>8</v></c></row>
    <row r="7" ht="22" customHeight="1"><c r="A7" t="s" s="3"><v>9</v></c><c r="B7" t="s" s="4"><v>10</v></c></row>
    <row r="8" ht="22" customHeight="1"><c r="A8" t="s" s="3"><v>11</v></c><c r="B8" t="s" s="4"><v>12</v></c></row>
    <row r="9" ht="22" customHeight="1"><c r="A9" t="s" s="3"><v>13</v></c><c r="B9" t="s" s="4"><v>14</v></c></row>
    <row r="10" ht="22" customHeight="1"><c r="A10" t="s" s="3"><v>15</v></c><c r="B10" t="s" s="4"><v>16</v></c></row>
    <row r="11" ht="22" customHeight="1"><c r="A11" t="s" s="3"><v>17</v></c><c r="B11" t="s" s="4"><v>18</v></c></row>
    <row r="12" ht="22" customHeight="1"><c r="A12" t="s" s="3"><v>19</v></c><c r="B12" t="s" s="4"><v>20</v></c></row>
  </sheetData>
  <mergeCells count="1">
    <mergeCell ref="A1:B1"/>
  </mergeCells>
  <pageSetup paperSize="9" orientation="portrait"/>
</worksheet>`;

export function generateStarterFormUserXlsx(): ArrayBuffer {
  const zip = new PizZip();
  zip.file("[Content_Types].xml", CONTENT_TYPES_XML);
  zip.file("_rels/.rels", RELS_XML);
  zip.file("xl/_rels/workbook.xml.rels", WORKBOOK_RELS_XML);
  zip.file("xl/workbook.xml", WORKBOOK_XML);
  zip.file("xl/styles.xml", STYLES_XML);
  zip.file("xl/sharedStrings.xml", buildSharedStringsXml());
  zip.file("xl/worksheets/sheet1.xml", SHEET1_XML);

  const uint8 = zip.generate({
    type: "uint8array",
    compression: "DEFLATE",
  });

  const buffer = new ArrayBuffer(uint8.byteLength);
  new Uint8Array(buffer).set(uint8);
  return buffer;
}
