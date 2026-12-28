export function reference(a, k = 30) {
  let lossCents = 0,
    start = 0,
    end = 0;
  for (let i = 1; i <= a.length; i++) {
    let loss = 0;
    for (let j = i - 1; j >= Math.max(0, i - k); j--) {
      loss -= a[j];
      if (loss > lossCents || (loss === lossCents && loss > 0 && end === i)) {
        lossCents = loss;
        start = j;
        end = i;
      }
    }
  }
  return { lossCents, start, end };
}
export function generate(n, seed = 17) {
  function rnd() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % 10000;
  }
  return Array.from({ length: n }, () => rnd() - 5000);
}
