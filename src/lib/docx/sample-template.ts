import PizZip from "pizzip";

const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

const RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

const DOCUMENT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:color w:val="111827"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:after="100" w:line="276" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
</w:styles>`;

const DOCUMENT_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <!-- KOP SURAT -->
    <w:p>
      <w:pPr>
        <w:jc w:val="center"/>
        <w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/>
      </w:pPr>
      <w:r>
        <w:rPr>
          <w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>
          <w:b/>
          <w:color w:val="1E1B4B"/>
          <w:sz w:val="32"/>
        </w:rPr>
        <w:t>PT MODIFILE TEKNOLOGI NUSANTARA</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:pPr>
        <w:jc w:val="center"/>
        <w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/>
      </w:pPr>
      <w:r>
        <w:rPr>
          <w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>
          <w:b/>
          <w:color w:val="4338CA"/>
          <w:sz w:val="20"/>
        </w:rPr>
        <w:t>DIVISI OPERASIONAL &amp; ADMINISTRASI PERUSAHAAN</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:pPr>
        <w:jc w:val="center"/>
        <w:spacing w:before="0" w:after="80" w:line="240" w:lineRule="auto"/>
      </w:pPr>
      <w:r>
        <w:rPr>
          <w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>
          <w:color w:val="475569"/>
          <w:sz w:val="16"/>
        </w:rPr>
        <w:t>Jl. Jenderal Sudirman Kav. 60, Jakarta Selatan 12190  |  Telp. (021) 5099-4120  |  sekretariat@modifile.id</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:pPr>
        <w:pBdr>
          <w:bottom w:val="double" w:sz="12" w:space="4" w:color="1E1B4B"/>
        </w:pBdr>
        <w:spacing w:before="0" w:after="240" w:line="80" w:lineRule="exact"/>
      </w:pPr>
    </w:p>

    <!-- HEADER METADATA & TANGGAL -->
    <w:tbl>
      <w:tblPr>
        <w:tblW w:w="9355" w:type="dxa"/>
        <w:tblBorders>
          <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        </w:tblBorders>
        <w:tblCellMar>
          <w:top w:w="25" w:type="dxa"/>
          <w:bottom w:w="25" w:type="dxa"/>
          <w:left w:w="0" w:type="dxa"/>
          <w:right w:w="40" w:type="dxa"/>
        </w:tblCellMar>
      </w:tblPr>
      <w:tblGrid>
        <w:gridCol w:w="1350"/>
        <w:gridCol w:w="250"/>
        <w:gridCol w:w="4555"/>
        <w:gridCol w:w="3200"/>
      </w:tblGrid>
      <w:tr>
        <w:tc>
          <w:tcPr><w:tcW w:w="1350" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="20"/></w:pPr><w:r><w:t>Nomor</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="250" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="20"/></w:pPr><w:r><w:t>:</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="4555" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="20"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>{{nomor_surat}}</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="3200" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:jc w:val="right"/><w:spacing w:after="20"/></w:pPr><w:r><w:t>{{kota}}, {{tanggal_surat}}</w:t></w:r></w:p>
        </w:tc>
      </w:tr>
      <w:tr>
        <w:tc>
          <w:tcPr><w:tcW w:w="1350" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="20"/></w:pPr><w:r><w:t>Lampiran</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="250" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="20"/></w:pPr><w:r><w:t>:</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="4555" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="20"/></w:pPr><w:r><w:t>{{lampiran}}</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="3200" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="20"/></w:pPr><w:r><w:t></w:t></w:r></w:p>
        </w:tc>
      </w:tr>
      <w:tr>
        <w:tc>
          <w:tcPr><w:tcW w:w="1350" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="20"/></w:pPr><w:r><w:t>Perihal</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="250" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="20"/></w:pPr><w:r><w:t>:</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="4555" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="20"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>{{perihal}}</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="3200" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="20"/></w:pPr><w:r><w:t></w:t></w:r></w:p>
        </w:tc>
      </w:tr>
    </w:tbl>

    <!-- TUJUAN PENERIMA -->
    <w:p>
      <w:pPr><w:spacing w:before="240" w:after="40"/></w:pPr>
      <w:r><w:t>Kepada Yth.</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:spacing w:before="0" w:after="40"/></w:pPr>
      <w:r><w:rPr><w:b/></w:rPr><w:t>{{nama_penerima}}</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:spacing w:before="0" w:after="40"/></w:pPr>
      <w:r><w:t>{{jabatan_penerima}}</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:spacing w:before="0" w:after="220"/></w:pPr>
      <w:r><w:t xml:space="preserve">Di </w:t></w:r>
      <w:r><w:t>{{alamat_penerima}}</w:t></w:r>
    </w:p>

    <!-- SALAM & PEMBUKA -->
    <w:p>
      <w:pPr><w:spacing w:before="40" w:after="120"/></w:pPr>
      <w:r><w:t>Dengan hormat,</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr>
        <w:jc w:val="both"/>
        <w:spacing w:before="0" w:after="160" w:line="276" w:lineRule="auto"/>
      </w:pPr>
      <w:r>
        <w:t>Sehubungan dengan agenda koordinasi strategis serta evaluasi program kerja perusahaan, dengan ini kami mengundang Bapak/Ibu untuk hadir pada rapat resmi yang akan diselenggarakan pada:</w:t>
      </w:r>
    </w:p>

    <!-- TABEL DETAIL ACARA -->
    <w:tbl>
      <w:tblPr>
        <w:tblW w:w="9355" w:type="dxa"/>
        <w:tblBorders>
          <w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
          <w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
        </w:tblBorders>
        <w:tblCellMar>
          <w:top w:w="100" w:type="dxa"/>
          <w:bottom w:w="100" w:type="dxa"/>
          <w:left w:w="150" w:type="dxa"/>
          <w:right w:w="150" w:type="dxa"/>
        </w:tblCellMar>
      </w:tblPr>
      <w:tblGrid>
        <w:gridCol w:w="2600"/>
        <w:gridCol w:w="6755"/>
      </w:tblGrid>
      <w:tr>
        <w:tc>
          <w:tcPr>
            <w:tcW w:w="2600" w:type="dxa"/>
            <w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>
          </w:tcPr>
          <w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>Hari / Tanggal</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="6755" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:t>{{tanggal_acara}}</w:t></w:r></w:p>
        </w:tc>
      </w:tr>
      <w:tr>
        <w:tc>
          <w:tcPr>
            <w:tcW w:w="2600" w:type="dxa"/>
            <w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>
          </w:tcPr>
          <w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>Waktu</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="6755" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:t>{{waktu_acara}}</w:t></w:r></w:p>
        </w:tc>
      </w:tr>
      <w:tr>
        <w:tc>
          <w:tcPr>
            <w:tcW w:w="2600" w:type="dxa"/>
            <w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>
          </w:tcPr>
          <w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>Tempat</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="6755" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:t>{{tempat_acara}}</w:t></w:r></w:p>
        </w:tc>
      </w:tr>
      <w:tr>
        <w:tc>
          <w:tcPr>
            <w:tcW w:w="2600" w:type="dxa"/>
            <w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>
          </w:tcPr>
          <w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>Agenda Pembahasan</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="6755" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:t>{{agenda_rapat}}</w:t></w:r></w:p>
        </w:tc>
      </w:tr>
    </w:tbl>

    <!-- KETERANGAN TAMBAHAN -->
    <w:p>
      <w:pPr>
        <w:jc w:val="both"/>
        <w:spacing w:before="200" w:after="140" w:line="276" w:lineRule="auto"/>
      </w:pPr>
      <w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Catatan / Keterangan: </w:t></w:r>
      <w:r><w:t>{{keterangan_tambahan}}</w:t></w:r>
    </w:p>

    <!-- PENUTUP -->
    <w:p>
      <w:pPr>
        <w:jc w:val="both"/>
        <w:spacing w:before="0" w:after="320" w:line="276" w:lineRule="auto"/>
      </w:pPr>
      <w:r>
        <w:t>Demikian surat undangan ini kami sampaikan. Mengingat pentingnya agenda pembahasan tersebut, besar harapan kami agar Bapak/Ibu dapat hadir tepat pada waktunya. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.</w:t>
      </w:r>
    </w:p>

    <!-- BLOK TANDA TANGAN -->
    <w:tbl>
      <w:tblPr>
        <w:tblW w:w="9355" w:type="dxa"/>
        <w:tblBorders>
          <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        </w:tblBorders>
      </w:tblPr>
      <w:tblGrid>
        <w:gridCol w:w="4955"/>
        <w:gridCol w:w="4400"/>
      </w:tblGrid>
      <w:tr>
        <w:tc>
          <w:tcPr><w:tcW w:w="4955" w:type="dxa"/></w:tcPr>
          <w:p><w:r><w:t></w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="4400" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:spacing w:after="40"/></w:pPr><w:r><w:t>Hormat kami,</w:t></w:r></w:p>
          <w:p><w:pPr><w:spacing w:after="680"/></w:pPr><w:r><w:t>{{jabatan_pengirim}}</w:t></w:r></w:p>
          <w:p><w:pPr><w:spacing w:after="30"/></w:pPr><w:r><w:rPr><w:b/><w:u w:val="single"/></w:rPr><w:t>{{nama_pengirim}}</w:t></w:r></w:p>
          <w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:color w:val="475569"/><w:sz w:val="20"/></w:rPr><w:t>NIP. {{nip_pengirim}}</w:t></w:r></w:p>
        </w:tc>
      </w:tr>
    </w:tbl>

    <!-- PAGE SETUP A4 -->
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

export const SAMPLE_TEMPLATE_NAME = "Surat Undangan Rapat Resmi";
export const SAMPLE_TEMPLATE_FILENAME = "Template_Surat_Undangan_Rapat.docx";

/**
 * Generates a valid, professionally styled Indonesian formal letter (.docx)
 * containing kop surat, tables, margins, and {{variable}} placeholders.
 */
export function generateSampleDocxArrayBuffer(): ArrayBuffer {
  const zip = new PizZip();
  zip.file("[Content_Types].xml", CONTENT_TYPES_XML);
  zip.file("_rels/.rels", RELS_XML);
  zip.file("word/_rels/document.xml.rels", DOCUMENT_RELS_XML);
  zip.file("word/styles.xml", STYLES_XML);
  zip.file("word/document.xml", DOCUMENT_XML);

  const uint8 = zip.generate({
    type: "uint8array",
    compression: "DEFLATE",
  });

  // Copy into a clean standalone ArrayBuffer
  const buffer = new ArrayBuffer(uint8.byteLength);
  new Uint8Array(buffer).set(uint8);
  return buffer;
}

const BAST_DOCUMENT_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="60"/></w:pPr>
      <w:r><w:rPr><w:b/><w:sz w:val="28"/></w:rPr><w:t>BERITA ACARA SERAH TERIMA (BAST)</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="200"/></w:pPr>
      <w:r><w:rPr><w:b/><w:sz w:val="22"/></w:rPr><w:t>Nomor: {{nomor_bast}}</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:jc w:val="both"/><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr>
      <w:r><w:t>Pada hari ini tanggal {{tanggal_bast}}, telah dilakukan serah terima pengelolaan User ID Administrator Data Warehouse (DWH) Terpusat untuk {{nama_instansi}} {{Kab_Kota}} antara:</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:spacing w:after="60"/></w:pPr>
      <w:r><w:rPr><w:b/></w:rPr><w:t>1. Pihak Pertama (Pejabat Terdahulu): </w:t></w:r>
      <w:r><w:t>{{nama_pejabat_terdahulu}} ({{jabatan_pejabat_terdahulu}})</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:spacing w:after="180"/></w:pPr>
      <w:r><w:rPr><w:b/></w:rPr><w:t>2. Pihak Kedua (Pejabat Terbaru): </w:t></w:r>
      <w:r><w:t>{{nama_pejabat_terbaru}} ({{jabatan_pejabat_terbaru}})</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:jc w:val="both"/><w:spacing w:after="240" w:line="276" w:lineRule="auto"/></w:pPr>
      <w:r><w:t>Demikian Berita Acara Serah Terima ini dibuat untuk dipergunakan sebagaimana mestinya.</w:t></w:r>
    </w:p>
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`;

/**
 * Generates a valid starter BAST (.docx) template that can be replaced anytime
 * via "Perbarui Template" once the final BAST Word document & variables are provided.
 */
export function generateStarterBastDocx(): ArrayBuffer {
  const zip = new PizZip();
  zip.file("[Content_Types].xml", CONTENT_TYPES_XML);
  zip.file("_rels/.rels", RELS_XML);
  zip.file("word/_rels/document.xml.rels", DOCUMENT_RELS_XML);
  zip.file("word/styles.xml", STYLES_XML);
  zip.file("word/document.xml", BAST_DOCUMENT_XML);

  const uint8 = zip.generate({
    type: "uint8array",
    compression: "DEFLATE",
  });

  const buffer = new ArrayBuffer(uint8.byteLength);
  new Uint8Array(buffer).set(uint8);
  return buffer;
}
