import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { Document, Packer, Paragraph, Table, TableRow, TableCell, TextRun, WidthType, HeadingLevel } from 'docx'

export const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-GB')
export const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-GB')

function rows(items, noQty) {
  const head = ['#', 'Barcode', ...(noQty ? [] : ['Qty']), 'Date', 'Time']
  const body = items.map((it, i) => [i + 1, it.code, ...(noQty ? [] : [it.qty]), fmtDate(it.time), fmtTime(it.time)])
  return { head, body }
}

export const FORMATS = {
  xlsx: { ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  docx: { ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  pdf: { ext: 'pdf', mime: 'application/pdf' },
}

export async function buildFile(format, name, items, noQty) {
  const { head, body } = rows(items, noQty)
  const { ext, mime } = FORMATS[format]
  let blob
  if (format === 'xlsx') {
    const ws = XLSX.utils.aoa_to_sheet([head, ...body])
    ws['!cols'] = head.map((h) => ({ wch: h === 'Barcode' ? 26 : 12 }))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Barcodes')
    blob = new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: mime })
  } else if (format === 'pdf') {
    const doc = new jsPDF()
    doc.setFontSize(16)
    doc.text(name, 14, 16)
    doc.setFontSize(10)
    doc.text(`Total: ${items.length}`, 14, 23)
    autoTable(doc, { head: [head], body, startY: 28, headStyles: { fillColor: [76, 52, 140] } })
    blob = doc.output('blob')
  } else {
    const cell = (t, bold) =>
      new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: String(t), bold })] })] })
    const doc = new Document({
      sections: [{
        children: [
          new Paragraph({ text: name, heading: HeadingLevel.HEADING_1 }),
          new Paragraph({ text: `Total: ${items.length}` }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({ children: head.map((h) => cell(h, true)) }),
              ...body.map((r) => new TableRow({ children: r.map((c) => cell(c)) })),
            ],
          }),
        ],
      }],
    })
    blob = await Packer.toBlob(doc)
  }
  const safe = (name || 'kottra').replace(/[\\/:*?"<>|]/g, '_')
  return { blob, filename: `${safe}.${ext}`, mime }
}

export function download(blob, filename) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

// Opens the phone's share sheet (Telegram, Gmail, etc.). Returns false if unsupported.
export async function share(blob, filename, mime, title) {
  const file = new File([blob], filename, { type: mime })
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title }) } catch (e) { if (e.name !== 'AbortError') throw e }
    return true
  }
  return false
}
