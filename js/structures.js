// structures.js
// The two linear data structures the game is built around.
//
// Stack (LIFO): ARK-7's navigation memory. Every lane laid or star jumped
//   to is pushed; Undo pops the most recent move.
// Queue (FIFO): the journey home. Sectors wait in order; when one is
//   cleared it is dequeued and the next one comes to the front. The radio
//   also uses a Queue so messages play in the order they arrive.

class Stack {
  constructor() {
    this.items = [];
  }

  push(item) {
    this.items.push(item);
  }

  pop() {
    return this.items.pop(); // undefined when empty
  }

  peek() {
    return this.items[this.items.length - 1];
  }

  get size() {
    return this.items.length;
  }

  isEmpty() {
    return this.items.length === 0;
  }

  clear() {
    this.items = [];
  }

  // Top of the stack first, for drawing.
  toArray() {
    return [...this.items].reverse();
  }
}

class Queue {
  constructor(items = []) {
    this.items = [...items];
    this.head = 0; // index of the front item; avoids O(n) Array.shift()
  }

  enqueue(item) {
    this.items.push(item);
  }

  dequeue() {
    if (this.isEmpty()) return undefined;
    const item = this.items[this.head];
    this.head++;
    return item;
  }

  front() {
    return this.items[this.head];
  }

  get size() {
    return this.items.length - this.head;
  }

  isEmpty() {
    return this.size === 0;
  }

  clear() {
    this.items = [];
    this.head = 0;
  }

  // Front of the queue first.
  toArray() {
    return this.items.slice(this.head);
  }
}
