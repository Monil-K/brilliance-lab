import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Chessboard } from 'react-chessboard'
import { Chess } from 'chess.js'
import { moveNumber, parsePgn, positionAt, type ReplayGame, validateFen } from './lib/game'
import { labelGlyph, type MoveAnalysis } from './lib/labels'
import { isUnfinished, ReviewEngine } from './reviewEngine'
import { StockfishClient } from './lib/stockfish'
import { analyzeMove, evaluationText } from './lib/analysis'
import { searchPosition, type Plan } from './lib/coach'
import { loadOpeningBook } from './lib/openingBook'
import { creativityLossBudget, mostLikelyVerifiedResponse } from './lib/planner'
import './App.css'

const SAMPLE_PGN = `[Event "Evergreen Game"]
[Site "Berlin"]
[Date "1852.??.??"]
[White "Adolf Anderssen"]
[Black "Jean Dufresne"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3 Ba5 6. d4 exd4
7. O-O d3 8. Qb3 Qf6 9. e5 Qg6 10. Re1 Nge7 11. Ba3 b5 12. Qxb5 Rb8
13. Qa4 Bb6 14. Nbd2 Bb7 15. Ne4 Qf5 16. Bxd3 Qh5 17. Nf6+ gxf6
18. exf6 Rg8 19. Rad1 Qxf3 20. Rxe7+ Nxe7 21. Qxd7+ Kxd7
22. Bf5+ Ke8 23. Bd7+ Kf8 24. Bxe7# 1-0`

function emptyReplay(fen = new Chess().fen()): ReplayGame {
  return { initialFen: fen, moves: [], headers: {} }
}

function moveColor(label: MoveAnalysis['label']): string {
  if (label === 'Book') return '#d7b56d'
  if (label === 'Brilliant') return '#60e7ff'
  if (label === 'Great') return '#c4a7ff'
  if (label === 'Best' || label === 'Excellent') return '#72e0a7'
  if (label === 'Good') return '#8db8e8'
  if (label === 'Inaccuracy') return '#e5c567'
  if (label === 'Mistake') return '#ef9a65'
  return '#ff6258'
}

function moveName(fen: string, uci: string): string {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
  } catch {
    return uci
  }
}

function formatLine(fen: string, line?: string[]) {
  const board = new Chess(fen)
  return line?.slice(0, 6).map(move => board.move(move).san).join(' ')
}

function App() {
  const [game, setGame] = useState<ReplayGame>(() => emptyReplay())
  const [original, setOriginal] = useState<{
    game: ReplayGame, ply: number, analyses: Record<number, MoveAnalysis>
  } | null>(null)
  const [ply, setPly] = useState(0)
  const [pgn, setPgn] = useState(SAMPLE_PGN)
  const [fen, setFen] = useState(new Chess().fen())
  const [orientation, setOrientation] = useState<'white' | 'black'>('white')
  const [error, setError] = useState('')
  const [analyses, setAnalyses] = useState<Record<number, MoveAnalysis>>({})
  const [analysisProgress, setAnalysisProgress] = useState<number | null>(null)
  const [unfinished, setUnfinished] = useState<number[]>([])
  const [elo, setElo] = useState(1500)
  const [creativity, setCreativity] = useState(50)
  const [planLoading, setPlanLoading] = useState(false)
  const [result, setResult] = useState<{ board: Chess, plan: Plan } | null>(null)
  const [noOpportunityFound, setNoOpportunityFound] = useState(false)
  const [coaching, setCoaching] = useState(true)
  const [userSide, setUserSide] = useState<'w' | 'b'>('w')
  const [liveAnalysisLoading, setLiveAnalysisLoading] = useState(false)
  const [maiaDegraded, setMaiaDegraded] = useState(false)
  const engineRef = useRef<ReviewEngine | null>(null)
  const [useMaia, setUseMaia] = useState(true)
  const [manual, setManual] = useState<Chess | null>(null)
  const [uncertain, setUncertain] = useState(false)
  const [promotion, setPromotion] = useState('q')
  const [planError, setPlanError] = useState('')

  const board = useMemo(() => positionAt(game, ply), [game, ply])
  const boardFen = board.fen()
  const outcome = board.isCheckmate() ? 'Checkmate' : board.isDraw() ? 'Draw' : null
  const setupPlan = result?.board === board ? result.plan : null
  const reviewing = analysisProgress !== null
  const [playing, setPlaying] = useState(false)
  const currentMove = ply > 0 ? game.moves[ply - 1] : null
  const currentAnalysis = currentMove ? analyses[ply - 1] : undefined
  const positionBeforeCurrent = currentMove ? positionAt(game, ply - 1).fen() : boardFen
  const title = [game.headers.White, game.headers.Black].filter(Boolean).join(' vs ')

  const analysisArrows = useMemo(() => {
    const arrows = []
    if (currentMove && currentAnalysis) {
      arrows.push({ startSquare: currentMove.from, endSquare: currentMove.to, color: moveColor(currentAnalysis.label) })
      if (currentAnalysis.bestMove !== currentMove.lan) {
        arrows.push({ startSquare: currentAnalysis.bestMove.slice(0, 2), endSquare: currentAnalysis.bestMove.slice(2, 4), color: '#72e0a7' })
      }
    }
    if (setupPlan) {
      arrows.push({ startSquare: setupPlan.move.slice(0, 2), endSquare: setupPlan.move.slice(2, 4), color: '#60e7ff' })
    }
    return arrows
  }, [currentAnalysis, currentMove, setupPlan])

  useLayoutEffect(() => {
    setFen(boardFen)
    setManual(null)
  }, [board, boardFen])

  useLayoutEffect(() => {
    setResult(null)
    setNoOpportunityFound(false)
    setMaiaDegraded(false)
    setUncertain(false)
    setPlanError('')
    setPlanLoading(false)
    if (playing) return
    if (coaching ? board.turn() !== userSide : manual !== board) return
    const controller = new AbortController()
    const { signal } = controller
    let engine: StockfishClient | undefined
    setPlanLoading(true)
    const run = async () => {
      try {
        await loadOpeningBook()
        if (signal.aborted) return
        engine = new StockfishClient()
        const outcome = await searchPosition(engine, board, { elo, creativity, useMaia, signal })
        if (signal.aborted) return
        if (outcome.plan) setResult({ board, plan: outcome.plan })
        setNoOpportunityFound(!outcome.plan)
        setMaiaDegraded(outcome.degraded)
        setUncertain(outcome.unstable)
      } catch (cause) {
        if (!signal.aborted) setPlanError(cause instanceof Error ? cause.message : 'Opportunity planning failed.')
      } finally {
        engine?.destroy()
        if (!signal.aborted) setPlanLoading(false)
      }
    }
    const timer = window.setTimeout(() => void run(), 100)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      engine?.destroy()
    }
  }, [board, coaching, creativity, elo, userSide, useMaia, manual, playing])

  useLayoutEffect(() => {
    setLiveAnalysisLoading(false)
    if ((!coaching && !playing) || reviewing || !ply || currentAnalysis) return
    const index = ply - 1
    const engine = new ReviewEngine()
    let active = true
    setLiveAnalysisLoading(true)
    void (async () => {
      try {
        await loadOpeningBook()
        if (!active) return
        const value = await analyzeMove(engine, positionAt(game, index), game.moves[index])
        if (active) setAnalyses(current => ({ ...current, [index]: value }))
      } catch (cause) {
        if (active) {
          setPlaying(false)
          setError(cause instanceof Error ? cause.message : 'Move analysis failed.')
        }
      } finally {
        engine.destroy()
        if (active) setLiveAnalysisLoading(false)
      }
    })()
    return () => {
      active = false
      engine.destroy()
    }
  }, [coaching, playing, game, ply, currentAnalysis, reviewing])

  // Keep each verdict visible before advancing. Never skip a slow confirmation.
  useEffect(() => {
    if (!playing || !currentAnalysis) return
    if (ply === game.moves.length) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setPly(ply + 1), 1800)
    return () => window.clearTimeout(timer)
  }, [playing, ply, currentAnalysis, game])

  function seek(index: number) {
    setPlaying(false)
    setPly(index)
  }

  function toggleReplay() {
    if (playing) {
      setPlaying(false)
      return
    }
    setError('')
    setManual(null)
    if (!ply || ply === game.moves.length) setPly(1)
    setPlaying(true)
  }

  useEffect(() => () => {
    engineRef.current?.destroy()
    engineRef.current = null
  }, [])

  function loadPgn() {
    try {
      const parsed = parsePgn(pgn)
      cancelAnalysis()
      setOriginal(null)
      setGame(parsed)
      setPly(parsed.moves.length)
      setFen(parsed.initialFen)
      setAnalyses({})
      setUnfinished([])
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not read that PGN.')
    }
  }

  function loadFen() {
    try {
      const normalized = validateFen(fen)
      cancelAnalysis()
      setOriginal(null)
      setGame(emptyReplay(normalized))
      setPly(0)
      setFen(normalized)
      setAnalyses({})
      setUnfinished([])
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not read that FEN.')
    }
  }

  async function analyzeGame() {
    if (!game.moves.length || analysisProgress !== null) return
    setError('')
    setPlaying(false)
    // Each move is graded independently, so a stopped review can keep its grades.
    const done = Object.keys(analyses).length < game.moves.length ? analyses : {}
    const skipped: number[] = []
    setAnalyses(done)
    setUnfinished([])
    setAnalysisProgress(0)
    const engine = new ReviewEngine()
    engineRef.current = engine

    try {
      await loadOpeningBook()
      const before = new Chess(game.initialFen)
      for (let index = 0; index < game.moves.length; index += 1) {
        const playedMove = game.moves[index]
        if (engineRef.current !== engine) return
        if (!done[index]) {
          if (index) await engine.startMove()
          if (engineRef.current !== engine) return
          try {
            const result = await analyzeMove(engine, before, playedMove)
            if (engineRef.current !== engine) return
            setAnalyses((current) => ({ ...current, [index]: result }))
          } catch (cause) {
            if (engineRef.current !== engine || !isUnfinished(cause)) throw cause
            skipped.push(index)
            setUnfinished([...skipped])
          }
        }
        before.move(playedMove.lan)
        setAnalysisProgress(index + 1)
      }
      if (skipped.length) {
        const names = skipped.map(index => `${moveNumber(index, game.initialFen)} ${game.moves[index].san}`).join(', ')
        setError(`Stockfish could not finish checking ${names}. Every other move is graded. Choose Analyze game to try again.`)
      }
    } catch (cause) {
      if (engineRef.current === engine) setError(cause instanceof Error ? cause.message : 'Game analysis failed.')
    } finally {
      engine.destroy()
      if (engineRef.current === engine) {
        engineRef.current = null
        setAnalysisProgress(null)
      }
    }
  }

  function cancelAnalysis() {
    setPlaying(false)
    engineRef.current?.destroy()
    engineRef.current = null
    setAnalysisProgress(null)
  }

  function toggleVariation() {
    cancelAnalysis()
    setError('')
    setPromotion('q')
    setUnfinished([])
    if (original) {
      setGame(original.game)
      setPly(original.ply)
      setAnalyses(original.analyses)
      setOriginal(null)
      return
    }
    setOriginal({game, ply, analyses})
    setGame({...game, moves:game.moves.slice(0, ply)})
    setAnalyses(Object.fromEntries(Object.entries(analyses).filter(([index]) => Number(index) < ply)))
  }

  function dropPiece(sourceSquare: string, targetSquare: string | null): boolean {
    if (board.isGameOver() || !targetSquare || (game.moves.length > 0 && ply !== game.moves.length)) return false
    const editable = new Chess(boardFen)
    try {
      const move = editable.move({ from: sourceSquare, to: targetSquare, promotion })
      const nextGame = { ...game, moves: [...game.moves, move] }
      cancelAnalysis()
      setGame(nextGame)
      setUnfinished([])
      setPly(nextGame.moves.length)
      setFen(editable.fen())
      setPromotion('q')
      setNoOpportunityFound(false)
      return true
    } catch {
      return false
    }
  }

  const highlightedSquares: Record<string, { background: string; boxShadow?: string }> = {}
  if (currentMove) {
    highlightedSquares[currentMove.from] = { background: 'rgba(251, 191, 36, .45)' }
    highlightedSquares[currentMove.to] = { background: 'rgba(52, 211, 153, .48)' }
  }
  if (setupPlan) {
    highlightedSquares[setupPlan.move.slice(0, 2)] = { background: 'rgba(96,231,255,.30)', boxShadow: 'inset 0 0 0 3px rgba(96,231,255,.75)' }
    highlightedSquares[setupPlan.move.slice(2, 4)] = { background: 'rgba(96,231,255,.48)', boxShadow: 'inset 0 0 0 3px #60e7ff' }
  }

  const visiblePlanPath = (() => {
    if (!setupPlan) return []
    const path = [{ role: 'PLAY NOW', move: moveName(boardFen, setupPlan.move), tone: 'play' }]
    const response = mostLikelyVerifiedResponse(setupPlan.responses)
    if (!response) return path
    const route = new Chess(boardFen)
    route.move({ from: setupPlan.move.slice(0, 2), to: setupPlan.move.slice(2, 4), promotion: setupPlan.move[4] })
    path.push({ role: response.source === 'engine' ? 'STRONGEST DEFENSE' : 'POSSIBLE REPLY', move: moveName(route.fen(), response.move), tone: 'reply' })
    route.move({ from: response.move.slice(0, 2), to: response.move.slice(2, 4), promotion: response.move[4] })
    if (response.continuation) path.push({ role: 'BRILLIANCE TARGET', move: moveName(route.fen(), response.continuation), tone: 'target' })
    return path
  })()

  const planExplanation = setupPlan?.kind === 'immediate'
    ? setupPlan.defense
      ? 'Confirmed at depths 15 and 18. The follow-up also passed both checks against the strongest defense found.'
      : `Confirmed at depths 15 and 18. Engine line: ${formatLine(boardFen, setupPlan.line)}`
    : setupPlan && setupPlan.defense
      ? `Strongest defense found: ${moveName(new Chess(boardFen).move(setupPlan.move).after, setupPlan.defense)}. ${visiblePlanPath[1]?.role === 'STRONGEST DEFENSE' ? 'The idea survives this defense.' : 'The target depends on the displayed reply.'}`
      : ''

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <span className="eyebrow">CHESS INTELLIGENCE WORKBENCH</span>
          <h1>Brilliance Lab</h1>
        </div>
        <div className="status-pill"><span /> {coaching ? 'Automatic brilliance coaching active' : 'Manual analysis'}</div>
      </header>

      <section className="workspace">
        <aside className="panel import-panel">
          <div className="panel-heading">
            <div><span className="step">01</span><h2>Load a game</h2></div>
            <p>Import a PGN for replay or inspect any FEN position.</p>
          </div>

          <label htmlFor="pgn">PGN game</label>
          <textarea id="pgn" value={pgn} onChange={(event) => setPgn(event.target.value)} />
          <button className="primary" type="button" onClick={loadPgn}>Load and replay</button>

          <div className="divider"><span>or</span></div>

          <label htmlFor="fen">FEN position</label>
          <textarea className="fen-input" id="fen" value={fen} onChange={(event) => setFen(event.target.value)} />
          <button className="secondary" type="button" onClick={loadFen}>Open position</button>
          {(error || planError) && <p className="error" role="alert">{error || planError}</p>}
          <label htmlFor="promotion">Promote pawn to</label>
          <select id="promotion" value={promotion} onChange={event => setPromotion(event.target.value)}>
            <option value="q">Queen</option><option value="r">Rook</option>
            <option value="b">Bishop</option><option value="n">Knight</option>
          </select>
        </aside>

        <section className="board-column">
          <div className="game-title">
            <div>
              <span>{game.headers.Event || 'Analysis board'}</span>
              <strong>{title || 'Custom position'}</strong>
            </div>
            <button className="icon-button" onClick={() => setOrientation((side) => side === 'white' ? 'black' : 'white')} aria-label="Flip board">↻</button>
          </div>

          <div className="board-frame">
            {/* Do not carry in-flight replay animations into a draggable practice board. */}
            <Chessboard key={original ? 'practice' : 'main'} options={{
              id: 'brilliance-board',
              position: boardFen,
              boardOrientation: orientation,
              allowDragging: !board.isGameOver() && ply === game.moves.length,
              allowDrawingArrows: true,
              arrows: analysisArrows,
              squareStyles: highlightedSquares,
              animationDurationInMs: 180,
              boardStyle: { borderRadius: '10px', boxShadow: '0 18px 50px rgba(0,0,0,.35)' },
              darkSquareStyle: { backgroundColor: '#52665d' },
              lightSquareStyle: { backgroundColor: '#d9dfcf' },
              onPieceDrop: ({ sourceSquare, targetSquare }) => dropPiece(sourceSquare, targetSquare),
            }} />
          </div>

          <div className="arrow-legend">
            <span><i className="legend-played" />Played move</span>
            <span><i className="legend-best" />Green: engine-best comparison</span>
            {setupPlan && <span className="path-legend"><i className="legend-path" />Cyan: brilliance candidate</span>}
          </div>

          {coaching && !playing && <div className={`board-coach-card ${setupPlan ? `plan-${setupPlan.kind}` : ''}`} aria-live="polite">
            <div className="board-coach-heading"><span>YOUR BRILLIANCE COACH</span><b>{outcome ?? (board.turn() === userSide ? 'YOUR TURN' : 'WAITING FOR OPPONENT')}</b></div>
            {outcome ? <p>Game over. Step back to try a different move.</p>
              : planLoading ? <div className="board-coach-loading"><i />Checking candidate moves and defenses…</div>
              : setupPlan ? <>
                <strong>{setupPlan.kind === 'immediate' ? 'BRILLIANCE CANDIDATE' : 'BUILD THIS BRILLIANCE OPPORTUNITY'}: {moveName(boardFen, setupPlan.move)} <code>{setupPlan.move}</code></strong>
                <p>{planExplanation}</p>
                <div className="path-steps" aria-label="Brilliance route">{visiblePlanPath.map((step, index) => <div className={`path-step path-${step.tone}`} key={`${step.role}-${step.move}`}><b>{index + 1}</b><span>{step.role}</span><strong>{step.move}</strong></div>)}</div>
              </> : planError ? <p>Analysis incomplete. Switch coaching off and on to retry.</p>
              : noOpportunityFound && board.turn() === userSide
                ? <div className="no-opportunity"><strong>NO VERIFIED BRILLIANCE OPPORTUNITY FOUND</strong><p>{uncertain ? 'The searches disagreed.' : 'No confirmed line in the searched moves.'} No cyan brilliance arrow is shown.</p></div>
                : <p>{board.turn() === userSide ? 'Preparing your move automatically. A cyan arrow appears only when a verified brilliance opportunity is found.' : 'Enter the opponent move on the board. The coach will search again after their reply.'}</p>}
          </div>}

          <div className="transport">
            <button onClick={() => seek(0)} disabled={ply === 0} aria-label="First move">|‹</button>
            <button onClick={() => seek(ply - 1)} disabled={ply === 0} aria-label="Previous move">‹</button>
            <div className="active-move-summary" aria-live="polite" aria-atomic="true">
              {currentAnalysis && <b className={`active-label label-${currentAnalysis.label.toLowerCase()}`}>{labelGlyph[currentAnalysis.label]}</b>}
              <strong>{currentMove ? `${moveNumber(ply - 1, game.initialFen)} ${currentMove.san}` : 'Starting position'}</strong>
              <span>{currentAnalysis?.label === 'Brilliant' ? 'Candidate' : currentAnalysis?.label ?? `${ply} / ${game.moves.length} plies`}</span>
            </div>
            <button onClick={() => seek(ply + 1)} disabled={ply === game.moves.length} aria-label="Next move">›</button>
            <button onClick={() => seek(game.moves.length)} disabled={ply === game.moves.length} aria-label="Last move">›|</button>
          </div>
          {game.moves.length > 0 && <div className="replay-controls">
            <button className="secondary" disabled={reviewing} onClick={toggleReplay}>
              {playing ? 'Pause replay' : ply && ply < game.moves.length ? 'Play from here' : 'Replay game'}
            </button>
            <span role="status">{liveAnalysisLoading ? 'Checking move…' : currentAnalysis
              ? evaluationText(currentAnalysis) : `${ply} of ${game.moves.length} plies`}</span>
          </div>}
        </section>

        <aside className="panel moves-panel">
          <div className="panel-heading">
            <div><span className="step">02</span><h2>Review moves</h2></div>
            <p>{original ? 'Practice line. Returning to the game discards these trial moves.' : 'Choose any move to reconstruct its exact position.'}</p>
            {(original || (ply < game.moves.length && !outcome)) &&
              <button type="button" className="secondary" onClick={toggleVariation}>
                {original ? 'Return to game' : 'Try a variation'}
              </button>}
          </div>
          <div className="move-list">
            {game.moves.length === 0 ? (
              <div className="empty-state">Load a PGN to see the complete move timeline.</div>
            ) : game.moves.map((move, index) => {
              const analysis = analyses[index]
              return (
              <button className={ply === index + 1 ? 'active' : ''} key={`${move.lan}-${index}`} onClick={() => seek(index + 1)}>
                <span>{moveNumber(index, game.initialFen)}</span><strong>{move.san}</strong><em className={analysis ? `move-badge label-${analysis.label.toLowerCase()}` : ''}>{analysis ? <><b>{labelGlyph[analysis.label]}</b>{analysis.label === 'Brilliant' ? 'Candidate' : analysis.label}</> : unfinished.includes(index) ? 'Not finished' : 'Not analyzed'}</em>
              </button>
              )
            })}
          </div>
          <div className="coming-next">
            <span>STOCKFISH 18 LITE</span>
            <strong>{analysisProgress === null ? 'Objective move classification' : `Analyzing ${analysisProgress} of ${game.moves.length} moves`}</strong>
            {currentMove && currentAnalysis ? <div className="analysis-feedback">
              <div className={`feedback-symbol label-${currentAnalysis.label.toLowerCase()}`}>{labelGlyph[currentAnalysis.label]}</div>
              <div><strong>{currentAnalysis.label === 'Brilliant' ? 'Brilliance candidate' : currentAnalysis.label + ' move'}</strong><p>{currentAnalysis.brillianceScore}/100 brilliance · {evaluationText(currentAnalysis)} · depth {currentAnalysis.depth}</p></div>
              {currentAnalysis.label === 'Brilliant' && <p>Engine line: {formatLine(positionBeforeCurrent, currentAnalysis.line)}</p>}
              {currentAnalysis.acceptance?.filter(check => check.depth === 18).map(check =>
                <p key={check.reply}>If the opponent takes the piece, Stockfish finds {formatLine(boardFen,check.pv)}.</p>)}
              <ul>
                {(currentAnalysis.reasons?.length ? currentAnalysis.reasons : ['The engine found a stronger continuation.']).map((reason) => <li key={reason}>{reason}</li>)}
                <li><b>Best move:</b> {moveName(positionBeforeCurrent, currentAnalysis.bestMove)} <code>{currentAnalysis.bestMove}</code></li>
              </ul>
            </div> : <p>Stockfish runs in this browser. Candidate moves get a deeper check.</p>}
            {analysisProgress === null
              ? <button className="primary analyze-button" disabled={!game.moves.length} onClick={analyzeGame}>Analyze game</button>
              : <button className="secondary analyze-button" onClick={cancelAnalysis}>Cancel analysis</button>}
            <div className="maia-box">
              <div className="coach-header">
                <div><strong>Continuous coach</strong><small>Classifies every move and prepares your next idea automatically.</small></div>
                <button type="button" className={`coach-toggle ${coaching ? 'active' : ''}`} aria-pressed={coaching} onClick={() => {
                  setPlaying(false)
                  setCoaching((value) => !value)
                  setManual(null)
                }}>{coaching ? 'ON' : 'OFF'}</button>
              </div>
              <div className="side-picker" role="group" aria-label="Your side">
                <span>You play</span>
                <button type="button" className={userSide === 'w' ? 'active' : ''} aria-pressed={userSide === 'w'} onClick={() => { setUserSide('w'); setOrientation('white') }}>White</button>
                <button type="button" className={userSide === 'b' ? 'active' : ''} aria-pressed={userSide === 'b'} onClick={() => { setUserSide('b'); setOrientation('black') }}>Black</button>
              </div>
              {coaching && !playing && <p className="coach-status" role="status">{outcome ? `Game over. ${outcome}.` : liveAnalysisLoading ? 'Classifying this move…' : planLoading ? 'Preparing your next brilliance path…' : board.turn() === userSide ? 'Your turn. Play a move to compare it.' : 'Opponent turn. Enter their move on the board and coaching will continue.'}</p>}
              {maiaDegraded && <p className="maia-degraded" role="status">Human-response modeling is temporarily unavailable. The coach is continuing with Stockfish and forcing-reply verification.</p>}
              <label className="model-switch"><input type="checkbox" checked={useMaia} onChange={event => setUseMaia(event.target.checked)} /> Use Maia for replies</label>
              <p className="control-help">{useMaia ? 'Sends positions and ratings to the Maia API. Turn off for engine-only review.' : 'Engine only. No positions sent to Maia.'}</p>
              <div><label htmlFor="elo">Opponent level</label><input id="elo" type="number" min="800" max="2800" value={elo} onChange={(event) => { setElo(Math.max(800, Math.min(2800, Number(event.target.value)))) }} /></div>
              <label className="creativity-label" htmlFor="creativity"><span>Creativity</span><b>{creativity}%</b></label>
              <input className="creativity-slider" id="creativity" type="range" min="0" max="100" value={creativity} onChange={(event) => { setCreativity(Number(event.target.value)) }} />
              <p className="control-help">Higher creativity checks more alternatives. Setup cost limit: {creativityLossBudget(creativity)} centipawns.</p>
              {!coaching && !playing && <button className="primary analyze-button" onClick={() => setManual(manual === board ? null : board)}>{planLoading ? 'Cancel search' : manual === board ? 'Clear search' : 'Find brilliance path'}</button>}
              {!coaching && noOpportunityFound && <p>No confirmed path found.</p>}
              {!coaching && setupPlan && <div className="plan-result"><strong>{visiblePlanPath.map(step => step.move).join(' → ')}</strong><p>{planExplanation}</p></div>}
            </div>
          </div>
        </aside>
      </section>
    </main>
  )
}

export default App
