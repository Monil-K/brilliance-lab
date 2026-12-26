import {expect,it,vi} from 'vitest'
import {ReviewEngine} from './reviewEngine'

it('retries a stalled search at the original depth only once per review',async()=>{
  const stalled={analyze:vi.fn().mockRejectedValue(new Error('Stockfish analysis timed out.')),destroy:vi.fn()}
  const replacement={analyze:vi.fn().mockResolvedValueOnce({depth:18}).mockRejectedValue(new Error('Stockfish analysis timed out.')),destroy:vi.fn()}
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
  const factory=vi.fn(()=>({analyze:vi.fn().mockRejectedValue(new Error('Stockfish analysis timed out.')),destroy:vi.fn()}))
  const engine=new ReviewEngine(factory)
  const pending=engine.analyze('position',12)
  engine.destroy()
  await expect(pending).rejects.toThrow()
  expect(factory).toHaveBeenCalledOnce()
})
