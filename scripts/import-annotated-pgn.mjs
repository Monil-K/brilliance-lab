import fs from 'node:fs'
import path from 'node:path'
import { Chess } from 'chess.js'

export function splitGames(text) {
  const starts = [...text.matchAll(/^\s*\[Event\s/mg)].map((match) => match.index)
  if (starts.length === 0) return text.trim() ? [text.trim()] : []
  return starts.map((start, index) => text.slice(start, starts[index + 1] ?? text.length).trim()).filter(Boolean)
}

function tagsOf(gameText) {
  return Object.fromEntries([...gameText.matchAll(/^\s*\[([^\s]+)\s+"([^"]*)"\]\s*$/gm)].map((match) => [match[1], match[2]]))
}

function mainlineTokens(gameText) {
  const movetext = gameText.replace(/^\s*\[[^\n]*\]\s*$/gm, ' ')
  let clean = movetext.replace(/\{[^}]*\}/gs, ' ').replace(/;[^\n]*/g, ' ')
  while (/\([^()]*\)/s.test(clean)) clean = clean.replace(/\([^()]*\)/gs, ' ')
  return clean
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((token) => {
      if (/^\d+\.(\.\.)?$/.test(token)) return [token]
      const compact = token.match(/^(\d+)\.(\.\.)(\S+)$|^(\d+)\.(\S+)$/)
      if (!compact) return [token]
      const moveNumber = compact[1] ?? compact[4]
      const dots = compact[2] ?? ''
      const san = compact[3] ?? compact[5]
      return [`${moveNumber}.${dots}`, san]
    })
}

function annotationOf(token, nextToken) {
  const suffix = token.match(/(!!|\?\?|!\?|\?!|!|\?)$/)?.[1]
  if (suffix) return suffix
  if (nextToken === '$3') return '!!'
  if (nextToken === '$4') return '??'
  if (nextToken === '$1') return '!'
  if (nextToken === '$2') return '?'
  return null
}

function verdictOf(annotation) {
  if (annotation === '!!') return 'candidate-positive'
  if (annotation === '?' || annotation === '??') return 'candidate-negative'
  return null
}

function cleanSan(token) {
  return token.replace(/(!!|\?\?|!\?|\?!|!|\?)$/, '')
}

export function importAnnotatedPgn(text, source) {
  const records = []
  const issues = []
  const seen = new Map()

  splitGames(text).forEach((gameText, gameIndex) => {
    const tags = tagsOf(gameText)
    const chess = new Chess()
    if (tags.FEN) {
      try { chess.load(tags.FEN) } catch (error) {
        issues.push({ gameIndex, type: 'invalid-fen', message: String(error) })
        return
      }
    }
    const tokens = mainlineTokens(gameText)
    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index]
      if (/^(\d+\.(\.\.)?|\d+\.\.\.|1-0|0-1|1\/2-1\/2|\*)$/.test(token) || /^\$\d+$/.test(token)) continue
      const annotation = annotationOf(token, tokens[index + 1])
      const fen = chess.fen()
      let move
      try { move = chess.move(cleanSan(token)) } catch (error) {
        issues.push({ gameIndex, token, ply: chess.history().length + 1, type: 'illegal-move', message: String(error) })
        break
      }
      const verdict = verdictOf(annotation)
      if (!verdict) continue
      const key = `${fen.split(' ').slice(0, 4).join(' ')}|${move.lan}`
      const record = {
        id: `${path.basename(source).replace(/\W+/g, '-').replace(/^-|-$/g, '').toLowerCase()}-${gameIndex + 1}-${chess.history().length}`,
        status: 'unreviewed', verdict, annotation,
        fen, move: move.lan, san: move.san,
        source: { file: source, gameIndex: gameIndex + 1, event: tags.Event ?? '', site: tags.Site ?? '', date: tags.Date ?? '', round: tags.Round ?? '', white: tags.White ?? '', black: tags.Black ?? '' },
      }
      const previous = seen.get(key)
      if (previous && previous.verdict !== verdict) {
        issues.push({ gameIndex, type: 'conflicting-label', key, first: previous.verdict, second: verdict })
      } else if (!previous) {
        seen.set(key, record)
        records.push(record)
      }
    }
  })
  return { version: 1, generatedAt: new Date().toISOString(), source, records, issues }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const [input, output] = process.argv.slice(2)
  if (!input || !output) {
    console.error('Usage: node scripts/import-annotated-pgn.mjs INPUT.pgn OUTPUT.json')
    process.exit(2)
  }
  const result = importAnnotatedPgn(fs.readFileSync(input, 'utf8'), input)
  fs.mkdirSync(path.dirname(output), { recursive: true })
  fs.writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`)
  console.log(`Imported ${result.records.length} annotated positions with ${result.issues.length} issues into ${output}.`)
  if (result.issues.length) process.exitCode = 1
}
