// One request at a time towards a third-party site, with a pause between two
// requests (politeness). Requests someone is waiting for (adding a card,
// importing a deck) go before background ones (texts checked after a search),
// and a background request that became useless (`skip`) is dropped unsent.
export function politeQueue({ gap = 350, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const urgent = [],
    background = [];
  let running = false;
  async function pump() {
    if (running) return;
    running = true;
    while (urgent.length || background.length) {
      const job = urgent.length ? urgent.shift() : background.shift();
      if (job.skip?.()) {
        job.resolve(job.fallback);
        continue;
      }
      try {
        job.resolve(await job.task());
      } catch (error) {
        job.reject(error);
      }
      await wait(gap);
    }
    running = false;
  }
  return {
    // Returns { promise, promote }: promote() moves a waiting background job
    // to the urgent lane when someone starts waiting for the same result.
    run(task, { background: low = false, skip, fallback } = {}) {
      let job;
      const promise = new Promise((resolve, reject) => {
        job = { task, resolve, reject, skip: low ? skip : undefined, fallback };
      });
      (low ? background : urgent).push(job);
      pump();
      return {
        promise,
        promote() {
          const i = background.indexOf(job);
          if (i < 0) return;
          background.splice(i, 1);
          job.skip = undefined;
          urgent.push(job);
        },
      };
    },
  };
}
