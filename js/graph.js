// graph.js
// Builds a random patch of sky. Under the story, it is a weighted graph:
// stars are nodes, and the "lanes" between nearby stars are edges whose
// weight is the light (or fuel) it costs to use them.

// Star names come from the lore list in data.js, so every star has a clue.
const STAR_NAMES = Object.keys(STAR_LORE);

const NEAREST_NEIGHBOURS = 3; // each star gets a line to its 3 closest stars
const MIN_STAR_GAP = 92;      // pixels between stars, so they never overlap
const LINE_CLEARANCE = 24;    // a line may not pass this close to another star

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// Places `count` stars at random inside `area` ({ x, y, w, h }),
// keeping a minimum gap between them.
function placeStars(count, area) {
  const names = shuffle([...STAR_NAMES]);
  const stars = [];
  let attempts = 0;
  while (stars.length < count && attempts < 10000) {
    attempts++;
    const candidate = {
      x: randomBetween(area.x, area.x + area.w),
      y: randomBetween(area.y, area.y + area.h),
    };
    const farEnough = stars.every(s => distanceBetween(s, candidate) >= MIN_STAR_GAP);
    if (farEnough) {
      stars.push({ id: stars.length, name: names[stars.length], ...candidate });
    }
  }
  return stars;
}

// The weight of a line is its "light cost": the distance, multiplied by a
// random haze factor (thin clouds / city glow make some lines costlier).
// The haze is what stops the answer from being "just pick the short lines".
function lightCost(a, b) {
  const haze = randomBetween(0.6, 1.8);
  return Math.max(1, Math.round((distanceBetween(a, b) / 20) * haze));
}

// Shortest distance from point p to the segment a–b.
function distanceToSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

// True if segments p1–p2 and q1–q2 properly cross (sharing an end star is fine).
function segmentsCross(p1, p2, q1, q2) {
  const side = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  return side(p1, p2, q1) * side(p1, p2, q2) < 0 && side(q1, q2, p1) * side(q1, q2, p2) < 0;
}

// Groups stars into connected components with a breadth-first search.
// Returns an array where component[i] is the group number of star i.
function findComponents(nodeCount, edges) {
  const neighbours = Array.from({ length: nodeCount }, () => []);
  for (const e of edges) {
    neighbours[e.a].push(e.b);
    neighbours[e.b].push(e.a);
  }
  const component = new Array(nodeCount).fill(-1);
  let groups = 0;
  for (let start = 0; start < nodeCount; start++) {
    if (component[start] !== -1) continue;
    const queue = [start];
    component[start] = groups;
    while (queue.length) {
      const current = queue.shift();
      for (const next of neighbours[current]) {
        if (component[next] === -1) {
          component[next] = groups;
          queue.push(next);
        }
      }
    }
    groups++;
  }
  return { component, groups };
}

// Builds a full sky graph: { nodes, edges, adjacency }.
function generateSky(starCount, area) {
  const nodes = placeStars(starCount, area);
  const edges = [];
  const existing = new Set();

  function addEdge(a, b) {
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (existing.has(key)) return;
    existing.add(key);
    edges.push({
      id: edges.length,
      a: Math.min(a, b),
      b: Math.max(a, b),
      w: lightCost(nodes[a], nodes[b]),
    });
  }

  // A line is "clean" if it does not graze another star or cross another
  // line. This keeps the sky readable.
  function isClean(a, b) {
    const p = nodes[a];
    const q = nodes[b];
    const grazesStar = nodes.some(s => s.id !== a && s.id !== b && distanceToSegment(s, p, q) < LINE_CLEARANCE);
    const crossesLine = edges.some(e => segmentsCross(p, q, nodes[e.a], nodes[e.b]));
    return !grazesStar && !crossesLine;
  }

  // 1. Link every star to its nearest neighbours (skipping messy lines).
  //    Shortest pairs go first, so short lines win over long ones.
  const pairs = [];
  for (const star of nodes) {
    nodes
      .filter(other => other.id !== star.id)
      .sort((p, q) => distanceBetween(star, p) - distanceBetween(star, q))
      .slice(0, NEAREST_NEIGHBOURS)
      .forEach(other => pairs.push([star.id, other.id]));
  }
  pairs.sort((x, y) => distanceBetween(nodes[x[0]], nodes[x[1]]) - distanceBetween(nodes[y[0]], nodes[y[1]]));
  for (const [a, b] of pairs) {
    if (isClean(a, b)) addEdge(a, b);
  }

  // 2. If the sky fell into separate islands, bridge them with the shortest
  //    possible line until everything is one connected graph.
  let { component, groups } = findComponents(nodes.length, edges);
  while (groups > 1) {
    let best = null;
    for (const p of nodes) {
      for (const q of nodes) {
        if (component[p.id] === 0 && component[q.id] !== 0 && isClean(p.id, q.id)) {
          const d = distanceBetween(p, q);
          if (!best || d < best.d) best = { p: p.id, q: q.id, d };
        }
      }
    }
    // Fallback: if no clean bridge exists, accept the shortest messy one.
    if (!best) {
      for (const p of nodes) {
        for (const q of nodes) {
          const d = distanceBetween(p, q);
          if (component[p.id] === 0 && component[q.id] !== 0 && (!best || d < best.d)) {
            best = { p: p.id, q: q.id, d };
          }
        }
      }
    }
    addEdge(best.p, best.q);
    ({ component, groups } = findComponents(nodes.length, edges));
  }

  return { nodes, edges, adjacency: buildAdjacency(nodes.length, edges) };
}

// adjacency[i] = list of { to, edge } for every line touching star i.
function buildAdjacency(nodeCount, edges) {
  const adjacency = Array.from({ length: nodeCount }, () => []);
  for (const edge of edges) {
    adjacency[edge.a].push({ to: edge.b, edge });
    adjacency[edge.b].push({ to: edge.a, edge });
  }
  return adjacency;
}

// Returns the edge between two stars, or undefined if there is none.
function edgeBetween(graph, a, b) {
  return graph.adjacency[a].find(link => link.to === b)?.edge;
}
