export function distribute(total, weights) {
  const safeWeights = weights.map((weight) => Math.max(1, Number(weight) || 1));
  const weightTotal = safeWeights.reduce((sum, weight) => sum + weight, 0);
  const sizes = [];
  let assigned = 0;

  for (let index = 0; index < safeWeights.length - 1; index += 1) {
    const remainingSlots = safeWeights.length - index - 1;
    const size = Math.min(
      Math.max(1, Math.round((total * safeWeights[index]) / weightTotal)),
      total - assigned - remainingSlots,
    );
    sizes.push(size);
    assigned += size;
  }

  sizes.push(total - assigned);
  return sizes;
}

export function resizeSizes(sizes, count, total) {
  const next = [...sizes];
  if (next.length === 0) return distribute(total, Array(count).fill(1));

  while (next.length < count) {
    const largestIndex = next.indexOf(Math.max(...next));
    const [largest] = next.splice(largestIndex, 1);
    const firstHalf = Math.floor(largest / 2);
    next.splice(largestIndex, 0, firstHalf, largest - firstHalf);
  }

  while (next.length > count) {
    const last = next.pop();
    next[next.length - 1] += last;
  }

  return next;
}
