import fs from 'node:fs'
import path from 'node:path'

const researchBaselineCommit = process.env.RESEARCH_BASELINE_COMMIT ?? '781bde4'

export function csvCell(value) {
  const text = value === null || value === undefined ? '' : Array.isArray(value) ? value.join('|') : String(value)
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function flattenPack(pack) {
  return [
    ...(pack.positives ?? []).map((record) => ({ ...record, provisionalSide: 'positive' })),
    ...(pack.negatives ?? []).map((record) => ({ ...record, provisionalSide: 'negative' })),
  ]
}

function fnv1a(text) {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash >>> 0
}

function deterministicOrder(records, seed) {
  return records
    .map((record) => ({
      record,
      rank: fnv1a(`${seed}|${record.id}|${record.fen}|${record.move ?? ''}|${record.san ?? ''}`),
    }))
    .sort((a, b) => a.rank - b.rank || a.record.id.localeCompare(b.record.id))
    .map(({ record }) => record)
}

function reviewerTemplate(record, reviewerSlot) {
  return {
    id: record.blindId,
    reviewer: reviewerSlot,
    qualifiedReviewer: false,
    label: '',
    motif: '',
    stockfishVerified: false,
    stockfishDepth: 0,
    pvDemonstratesIdea: false,
    duplicateExcluded: false,
    leakageExcluded: false,
    notes: '',
  }
}

export function buildBlindedReviewSession(pack, sourcePackPath = 'benchmarks/review/production-review-pack.json') {
  const seed = `${researchBaselineCommit}|${pack.generatedAt ?? 'pack'}|${sourcePackPath}`
  const ordered = deterministicOrder(flattenPack(pack), seed)
  const blindedRecords = ordered.map((record, index) => ({
    blindId: `case-${String(index + 1).padStart(4, '0')}`,
    recordId: record.id,
    provisionalSide: record.provisionalSide,
    provisionalVerdict: record.provisionalVerdict,
    category: record.category,
    fen: record.fen,
    move: record.move ?? null,
    san: record.san ?? null,
    source: record.source ?? null,
    status: record.status,
  }))
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    researchBaselineCommit,
    sourcePackPath,
    sourcePackGeneratedAt: pack.generatedAt ?? null,
    selected: pack.selected ?? null,
    note: 'Private coordinator session for blinded human validation. Share only the reviewer-facing CSV/templates, not this mapping file.',
    reviewerPacket: {
      files: ['cases.csv', 'reviewer-a.template.jsonl', 'reviewer-b.template.jsonl', 'README.md'],
      blindedFields: ['id', 'fen', 'move', 'san'],
      hiddenFields: ['provisionalSide', 'provisionalVerdict', 'category', 'source', 'detectorEvidence'],
    },
    records: blindedRecords,
  }
}

function reviewerCsv(session) {
  const headers = ['id', 'fen', 'move', 'san']
  const rows = session.records.map((record) => [record.blindId, record.fen, record.move ?? '', record.san ?? ''].map(csvCell).join(','))
  return `${headers.join(',')}\n${rows.join('\n')}\n`
}

function reviewerReadme(sourcePackPath, session) {
  return `# Human review packet\n\nThis packet is generated from \`${sourcePackPath}\` and frozen against research baseline commit \`${session.researchBaselineCommit}\`.\n\nReviewer-facing files:\n\n- \`cases.csv\`: blinded, randomized cases with only \`id\`, \`fen\`, \`move\`, and optional \`san\`.\n- \`reviewer-a.template.jsonl\` and \`reviewer-b.template.jsonl\`: independent blind review forms keyed only by blinded case ids.\n\nDo not share the private coordinator mapping file with reviewers. It contains hidden system-side metadata needed only after reviews are complete.\n\nRequired labels:\n\n- \`brilliant-now\`\n- \`future-opportunity\`\n- \`no-brilliance\`\n- \`not-brilliant\`\n- \`reject\` for disputed, unclear, duplicated, illegal, or insufficiently sourced cases\n\nPromotion and final metrics require two distinct qualified reviewers to agree on the same label and motif, confirm Stockfish depth >= 15, confirm the PV or reviewed counter-evidence, and exclude duplicates and leakage. Incomplete or disputed reviews stay blocked and must not enter final metrics.\n\nCoordinator-only follow-up commands after reviewers fill the JSONL files:\n\n\`\`\`bash\nnpm run review:promote -- benchmarks/review/human-review/review-session.private.json benchmarks/review/human-review/reviewer-a.filled.jsonl benchmarks/review/human-review/reviewer-b.filled.jsonl benchmarks/review/promoted-manifest-candidates.json\nnpm run review:metrics -- benchmarks/review/human-review/review-session.private.json benchmarks/review/human-review/reviewer-a.filled.jsonl benchmarks/review/human-review/reviewer-b.filled.jsonl benchmarks/review/human-review/metrics.json\n\`\`\`\n`
}

export function exportBlindedReviewPacket(packPath, outputDir) {
  const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'))
  const session = buildBlindedReviewSession(pack, packPath)
  fs.mkdirSync(outputDir, { recursive: true })
  fs.writeFileSync(path.join(outputDir, 'cases.csv'), reviewerCsv(session))
  for (const reviewer of ['reviewer-a', 'reviewer-b']) {
    fs.writeFileSync(
      path.join(outputDir, `${reviewer}.template.jsonl`),
      `${session.records.map((record) => JSON.stringify(reviewerTemplate(record, reviewer))).join('\n')}\n`,
    )
  }
  fs.writeFileSync(path.join(outputDir, 'review-session.private.json'), `${JSON.stringify(session, null, 2)}\n`)
  fs.writeFileSync(path.join(outputDir, 'README.md'), reviewerReadme(packPath, session))
  return {
    outputDir,
    cases: session.records.length,
    files: ['cases.csv', 'reviewer-a.template.jsonl', 'reviewer-b.template.jsonl', 'review-session.private.json', 'README.md'],
    researchBaselineCommit: session.researchBaselineCommit,
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const packPath = process.argv[2] ?? 'benchmarks/review/production-review-pack.json'
  const outputDir = process.argv[3] ?? 'benchmarks/review/human-review'
  console.log(JSON.stringify(exportBlindedReviewPacket(packPath, outputDir), null, 2))
}
