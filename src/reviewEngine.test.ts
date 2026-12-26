import {expect,it,vi} from 'vitest'
import {isUnfinished,ReviewEngine} from './reviewEngine'

it('retries a stalled search at the original depth only once per move',async()=>{
  const stalled={analyze:vi.fn().mockRejectedValue(new Error('Stockfish analysis timed out.')),destroy:vi.fn(),reset:vi.fn()}
  const replacement={analyze:vi.fn().mockResolvedValueOnce({depth:18}).mockRejectedValue(new Error('Stockfish analysis timed out.')),destroy:vi.fn(),reset:vi.fn()}
  const factory=vi.fn().mockReturnValueOnce(stalled).mockReturnValue(replacement)
  const engine=new ReviewEngine(factory)
  expect(await engine.analyze('position',18,'e2e4')).toEqual({depth:18})
  expect(stalled.destroy).toHaveBeenCalledOnce()
  expect(replacement.analyze).toHaveBeenCalledWith('position',18,'e2e4')
  await expect(engine.analyze('position',18)).rejects.toThrow('timed out')
  expect(factory.mock.calls).toEqual([[false],[true]])
  engine.destroy()
})

it('never restarts a cancelled game review',async()=>{
  const factory=vi.fn(()=>({analyze:vi.fn().mockRejectedValue(new Error('Stockfish analysis timed out.')),destroy:vi.fn(),reset:vi.fn()}))
  const engine=new ReviewEngine(factory)
  const pending=engine.analyze('position',12)
  engine.destroy()
  await expect(pending).rejects.toThrow()
  expect(factory).toHaveBeenCalledOnce()
})

it('clears earlier searches before each move and drops the recovery engine after its move',async()=>{
  const client=()=>({analyze:vi.fn().mockResolvedValue({depth:12}),destroy:vi.fn(),reset:vi.fn().mockResolvedValue(undefined)})
  const first=client(), recovery=client(), fresh=client()
  first.analyze.mockResolvedValueOnce({depth:12}).mockRejectedValueOnce(new Error('Stockfish analysis timed out.'))
  const factory=vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(recovery).mockReturnValueOnce(fresh)
  const engine=new ReviewEngine(factory)
  await engine.analyze('position',12)
  await engine.startMove()
  expect(first.reset).toHaveBeenCalledOnce()
  await engine.analyze('position',12)
  await engine.startMove()
  expect(recovery.reset).not.toHaveBeenCalled()
  expect(recovery.destroy).toHaveBeenCalledOnce()
  expect(factory.mock.calls).toEqual([[false],[true],[false]])
  await engine.startMove()
  expect(fresh.reset).toHaveBeenCalledOnce()
  engine.destroy()
  await expect(engine.startMove()).rejects.toThrow('cancelled')
})

it('gives the next move its own retry after one could not be finished',async()=>{
  const stalled=()=>({analyze:vi.fn().mockRejectedValue(new Error('Stockfish analysis timed out.')),destroy:vi.fn(),reset:vi.fn()})
  const factory=vi.fn(stalled)
  const engine=new ReviewEngine(factory)
  const failure=await engine.analyze('position',18).catch(error=>error)
  expect(isUnfinished(failure)).toBe(true)
  await engine.startMove()
  await expect(engine.analyze('position',18)).rejects.toThrow('timed out')
  expect(factory.mock.calls).toEqual([[false],[true],[false],[true]])
  expect(engine.retries).toBe(2)
  expect(isUnfinished(new Error('Analysis cancelled.'))).toBe(false)
  expect(isUnfinished(new Error('Stockfish startup timed out. Retry analysis.'))).toBe(false)
})
