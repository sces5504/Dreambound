// 規格包 portable/mono_list_sort.mjs 的移植（原樣保留演算法；房間修飾器放置照規格）。不要直接改演算法。
// Comparison overload in the shipped mscorlib ArraySortHelper.
export function monoComparisonSort(items, compare) {
  const swap = (a, b) => { [items[a], items[b]] = [items[b], items[a]]; };
  const swapIfGreater = (a, b) => {
    if (a !== b && compare(items[a], items[b]) > 0) swap(a, b);
  };

  function downHeap(lo, index, count) {
    const value = items[lo + index - 1];
    while (index <= Math.floor(count / 2)) {
      let child = index * 2;
      if (child < count && compare(items[lo + child - 1], items[lo + child]) < 0) child++;
      if (compare(value, items[lo + child - 1]) >= 0) break;
      items[lo + index - 1] = items[lo + child - 1];
      index = child;
    }
    items[lo + index - 1] = value;
  }

  function heapSort(lo, count) {
    for (let index = Math.floor(count / 2); index >= 1; index--) downHeap(lo, index, count);
    for (let end = count - 1; end > 0; end--) {
      swap(lo, lo + end);
      downHeap(lo, 1, end);
    }
  }

  function smallSort(lo, hi, count) {
    if (count === 2) {
      swapIfGreater(lo, hi);
    } else if (count === 3) {
      swapIfGreater(lo, hi - 1);
      swapIfGreater(lo, hi);
      swapIfGreater(hi - 1, hi);
    } else {
      for (let i = lo + 1; i <= hi; i++) {
        const value = items[i];
        let index = i;
        while (index > lo && compare(value, items[index - 1]) < 0) {
          items[index] = items[index - 1];
          index--;
        }
        items[index] = value;
      }
    }
  }

  function partition(lo, hi) {
    const middle = lo + Math.floor((hi - lo) / 2);
    swapIfGreater(lo, middle);
    swapIfGreater(lo, hi);
    swapIfGreater(middle, hi);
    const pivot = items[middle];
    swap(middle, hi - 1);
    let left = lo;
    let right = hi - 1;
    while (left < right) {
      do { left++; } while (compare(items[left], pivot) < 0);
      do { right--; } while (compare(pivot, items[right]) < 0);
      if (left >= right) break;
      swap(left, right);
    }
    swap(left, hi - 1);
    return left;
  }

  function sort(lo, hi, depth) {
    while (lo < hi) {
      const count = hi - lo + 1;
      if (count <= 16) {
        smallSort(lo, hi, count);
        return;
      }
      if (depth === 0) {
        heapSort(lo, count);
        return;
      }
      depth--;
      const pivot = partition(lo, hi);
      sort(pivot + 1, hi, depth);
      hi = pivot - 1;
    }
  }

  if (items.length > 1) sort(0, items.length - 1, 2 * (Math.floor(Math.log2(items.length)) + 1));
  return items;
}
