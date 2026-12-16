export interface CsvRecords {
  columns: string[]
  rows: Array<Record<string, string>>
}

export function parseCsv(text: string, delimiter = ','): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index] ?? ''
    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"'
          index += 1
        } else {
          quoted = false
        }
      } else {
        field += character
      }
      continue
    }

    if (character === '"') {
      quoted = true
    } else if (character === delimiter) {
      row.push(field)
      field = ''
    } else if (character === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (character !== '\r') {
      field += character
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows.filter((entry) => entry.some((value) => value.trim() !== ''))
}

export function parseCsvRecords(text: string, delimiter = ','): CsvRecords {
  const table = parseCsv(text, delimiter)
  const header = table.shift()
  if (!header || header.length === 0) return { columns: [], rows: [] }

  const columns = header.map((column) => column.trim())
  const rows = table.map((values) =>
    Object.fromEntries(columns.map((column, index) => [column, (values[index] ?? '').trim()]))
  )

  return { columns, rows }
}
