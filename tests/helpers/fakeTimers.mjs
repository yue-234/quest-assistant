/**
 * 测试专用可控虚拟计时器与微任务冲刷工具：
 * 避免真实 setTimeout(..., 40/500) 阻塞测试，同时精确验证延迟防抖与超时逻辑。
 */

export async function flushMicrotasks(rounds = 10) {
  for (let i = 0; i < rounds; i += 1) {
    await Promise.resolve();
  }
}

export function createFakeClock() {
  let now = 0;
  let nextId = 1;
  const tasks = new Map();

  const setTimeoutFn = (fn, delay = 0, ...args) => {
    const id = nextId++;
    const ms = Number.isFinite(Number(delay)) ? Math.max(0, Number(delay)) : 0;
    tasks.set(id, { id, fn, args, runAt: now + ms });
    return id;
  };

  const clearTimeoutFn = (id) => {
    tasks.delete(id);
  };

  const advanceAsync = async (ms = 0, { flushRounds = 80 } = {}) => {
    const target = now + Math.max(0, Number(ms) || 0);
    await flushMicrotasks(flushRounds);
    while (true) {
      let earliest = null;
      for (const task of tasks.values()) {
        if (task.runAt <= target && (!earliest || task.runAt < earliest.runAt || (task.runAt === earliest.runAt && task.id < earliest.id))) {
          earliest = task;
        }
      }
      if (!earliest) break;
      tasks.delete(earliest.id);
      now = earliest.runAt;
      try {
        earliest.fn(...earliest.args);
      } catch (err) {
        throw err;
      }
      await flushMicrotasks(flushRounds);
    }
    now = target;
  };

  return {
    setTimeout: setTimeoutFn,
    clearTimeout: clearTimeoutFn,
    advanceAsync,
    pendingCount: () => tasks.size,
  };
}
