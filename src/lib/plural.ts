/** "1 review", "2 reviews". Pass the plural when adding "s" is wrong. Words before the noun go in `noun`, e.g. "rated review". */
export function plural(count: number, noun: string, many = `${noun}s`) {
  return `${count} ${count === 1 ? noun : many}`;
}
