import { expect, test } from '@playwright/test';

test('home page loads and starts the 3D table', async ({ page }) => {
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') console.error(`[browser] ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/?test=1');
  await expect(page.getByRole('heading', { name: /Respeite a mesa/ })).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(window.__SINUCACLUB_TEST__)), { timeout: 30_000 }).toBe(true);
  await expect(page.locator('#pool3d')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Three.js startup failure keeps the 2D fallback available', async ({ page }) => {
  await page.route('**/node_modules/.vite/deps/three.js**', (route) => route.abort());
  await page.goto('/');

  await expect(page.locator('#pool')).toBeVisible();
  await expect(page.locator('#hint')).toContainText('módulo 3D não carregou');
  const fallback = page.locator('#pool');
  await fallback.scrollIntoViewIfNeeded();
  const box = await fallback.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box.x + box.width * 0.27, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.22, box.y + box.height * 0.5);
  await page.mouse.up();
  await expect(page.locator('#shots')).toHaveText('1');
});

test('WebGL initialization failure restores the 2D table with a useful message', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (['webgl', 'webgl2', 'experimental-webgl'].includes(type)) return null;
      return getContext.call(this, type, ...args);
    };
  });
  await page.goto('/');

  await expect(page.locator('#pool')).toBeVisible();
  await expect(page.locator('#hint')).toContainText('houve uma falha ao iniciar a mesa 3D');
});

test('mouse aiming stages the shot; the shoot button fires it', async ({ page }) => {
  await page.goto('/?test=1');
  const table = page.locator('#pool3d');
  await expect(table).toBeVisible();
  await table.scrollIntoViewIfNeeded();
  const box = await table.boundingBox();
  expect(box).not.toBeNull();

  const cue = await page.evaluate(() => window.__SINUCACLUB_TEST__.cueScreenPoint());
  await page.mouse.move(box.x + cue.x, box.y + cue.y);
  await page.mouse.down();
  await page.mouse.move(box.x + cue.x - 70, box.y + cue.y, { steps: 4 });
  await page.mouse.up();

  await expect(page.locator('#powerFill')).not.toHaveCSS('width', '0px');
  await expect(page.locator('#shots')).toHaveText('0');
  await page.locator('#shoot').click();
  await expect(page.locator('#shots')).toHaveText('1');
  await expect(page.locator('#turnLabel')).toContainText('TACANDO');
});

test('right mouse drag and Shift+drag rotate the camera without shooting', async ({ page }) => {
  await page.goto('/?test=1');
  const table = page.locator('#pool3d');
  await expect(table).toBeVisible();
  const before = await page.evaluate(() => window.__SINUCACLUB_TEST__.snapshot().camera);
  await page.locator('#zoomIn').click();
  const afterZoomIn = await page.evaluate(() => window.__SINUCACLUB_TEST__.snapshot().camera);
  expect(afterZoomIn.radius).toBeLessThan(before.radius);
  await page.locator('#zoomOut').click();
  await table.scrollIntoViewIfNeeded();
  const readyBox = await table.boundingBox();
  const beforeOrbit = await page.evaluate(() => window.__SINUCACLUB_TEST__.snapshot().camera);

  await page.mouse.move(readyBox.x + 30, readyBox.y + 30);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(readyBox.x + 70, readyBox.y + 45, { steps: 3 });
  await page.mouse.up({ button: 'right' });
  const afterRight = await page.evaluate(() => window.__SINUCACLUB_TEST__.snapshot().camera);
  expect(afterRight.x).not.toBeCloseTo(beforeOrbit.x, 3);

  await page.keyboard.down('Shift');
  await page.mouse.move(readyBox.x + 70, readyBox.y + 45);
  await page.mouse.down();
  await page.mouse.move(readyBox.x + 90, readyBox.y + 62, { steps: 3 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  const afterShift = await page.evaluate(() => window.__SINUCACLUB_TEST__.snapshot());
  expect(afterShift.camera.x).not.toBeCloseTo(afterRight.x, 3);
  expect(afterShift.shots).toBe(0);
});

test('touch pinch orbits and zooms, survives one-finger continuation, and ignores a third finger', async ({ page }) => {
  await page.goto('/?test=1');
  await page.setViewportSize({ width: 390, height: 844 });
  const table = page.locator('#pool3d');
  await expect(table).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.evaluate(() => {
    const canvas = document.querySelector('#pool3d');
    canvas.setPointerCapture = () => {};
    const send = (type, pointerId, x, y) => canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: 'touch',
      clientX: x,
      clientY: y,
      button: 0,
    }));
    window.__touchTest = send;
  });
  const before = await page.evaluate(() => window.__SINUCACLUB_TEST__.snapshot().camera);
  await page.evaluate(() => {
    const send = window.__touchTest;
    send('pointerdown', 1, 150, 150);
    send('pointerdown', 2, 250, 150);
    send('pointermove', 2, 280, 170);
  });
  const afterPinch = await page.evaluate(() => window.__SINUCACLUB_TEST__.snapshot().camera);
  expect(afterPinch.radius).not.toBeCloseTo(before.radius, 3);
  expect(afterPinch.x + afterPinch.z).not.toBeCloseTo(before.x + before.z, 3);

  await page.evaluate(() => {
    const send = window.__touchTest;
    send('pointerup', 2, 280, 170);
    send('pointermove', 1, 155, 158);
    send('pointerdown', 3, 340, 250);
  });
  const state = await page.evaluate(() => window.__SINUCACLUB_TEST__.snapshot());
  expect(state.aim).toBeNull();
  expect(state.shots).toBe(0);
  await page.evaluate(() => {
    const send = window.__touchTest;
    send('pointerup', 1, 155, 158);
    send('pointerup', 3, 340, 250);
  });
});

test('pointer cancellation and lost capture clear the staged aim safely', async ({ page }) => {
  await page.goto('/?test=1');
  await expect(page.locator('#pool3d')).toBeVisible();
  await page.evaluate(() => {
    const canvas = document.querySelector('#pool3d');
    canvas.setPointerCapture = () => {};
    const send = (type, pointerId) => canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: 'touch',
      clientX: 180,
      clientY: 180,
      button: 0,
    }));
    send('pointerdown', 8);
    send('pointercancel', 8);
    window.__cancelTest = send;
  });
  let state = await page.evaluate(() => window.__SINUCACLUB_TEST__.snapshot());
  expect(state.aim).toBeNull();

  await page.evaluate(() => {
    window.__cancelTest('pointerdown', 9);
    window.__cancelTest('lostpointercapture', 9);
  });
  state = await page.evaluate(() => window.__SINUCACLUB_TEST__.snapshot());
  expect(state.aim).toBeNull();
  expect(state.shots).toBe(0);
});

test('the rules engine rejects an eight-ball combo with the final group ball', async ({ page }) => {
  await page.goto('/?test=1');
  await expect.poll(() => page.evaluate(() => Boolean(window.__SINUCACLUB_TEST__))).toBe(true);
  const result = await page.evaluate(() => window.__SINUCACLUB_TEST__.resolveShot({
    shooter: 1,
    groups: { 1: 'lisas', 2: 'listradas' },
    pocketed: [7, 8],
    firstContact: 7,
    scratched: false,
    railHit: false,
    breakRailBallCount: 0,
    ownRemainingBefore: 1,
    isBreak: false,
  }));
  expect(result.gameOver).toBe(true);
  expect(result.winner).toBe(2);
  expect(result.foul).toBe(true);
});

test('exactly overlapping balls are separated deterministically without NaN', async ({ page }) => {
  await page.goto('/?test=1');
  await expect.poll(() => page.evaluate(() => Boolean(window.__SINUCACLUB_TEST__))).toBe(true);
  await page.evaluate(() => {
    const game = window.__SINUCACLUB_TEST__;
    game.setGameState({
      shots: 1,
      balls: [
        { n: 0, x: 0, z: 0, vx: 0.5, vz: 0 },
        { n: 1, x: 0, z: 0, vx: 0.5, vz: 0 },
      ],
    });
    game.stepPhysics();
  });
  const state = await page.evaluate(() => window.__SINUCACLUB_TEST__.snapshot());
  expect(state.firstContact).toBe(1);
  expect(state.balls).toHaveLength(2);
  for (const ball of state.balls) {
    expect(Number.isFinite(ball.x)).toBe(true);
    expect(Number.isFinite(ball.z)).toBe(true);
  }
  expect(Math.hypot(state.balls[0].x - state.balls[1].x, state.balls[0].z - state.balls[1].z)).toBeGreaterThanOrEqual(0.339);
});

test('ball collisions transfer speed and the cushions reverse outward velocity', async ({ page }) => {
  await page.goto('/?test=1');
  await expect.poll(() => page.evaluate(() => Boolean(window.__SINUCACLUB_TEST__))).toBe(true);
  const collision = await page.evaluate(() => {
    const game = window.__SINUCACLUB_TEST__;
    game.setGameState({
      shots: 2,
      balls: [
        { n: 0, x: -2.25, z: 0, vx: 0, vz: 0 },
        { n: 1, x: 0, z: 0, vx: 1, vz: 0 },
        { n: 2, x: 0.34, z: 0, vx: 0, vz: 0 },
      ],
    });
    game.stepPhysics();
    return game.snapshot().balls;
  });
  expect(collision[2].vx).toBeGreaterThan(0.5);
  expect(collision.every((ball) => Number.isFinite(ball.vx) && Number.isFinite(ball.vz))).toBe(true);

  const rebound = await page.evaluate(() => {
    const game = window.__SINUCACLUB_TEST__;
    game.setGameState({
      shots: 2,
      balls: [
        { n: 0, x: -2.25, z: 0, vx: 0, vz: 0 },
        { n: 1, x: 4.64, z: 0, vx: 1.5, vz: 0 },
      ],
    });
    game.stepPhysics();
    return game.snapshot().balls[1];
  });
  expect(rebound.vx).toBeLessThan(0);
  expect(rebound.x).toBeLessThanOrEqual(4.65);
});

test('each of the six pocket mouths captures a ball', async ({ page }) => {
  await page.goto('/?test=1');
  await expect.poll(() => page.evaluate(() => Boolean(window.__SINUCACLUB_TEST__))).toBe(true);
  const pockets = [[-4.65, -2.4], [0, -2.42], [4.65, -2.4], [-4.65, 2.4], [0, 2.42], [4.65, 2.4]];

  for (const [x, z] of pockets) {
    const state = await page.evaluate(({ x, z }) => {
      const game = window.__SINUCACLUB_TEST__;
      game.setGameState({
        shots: 1,
        balls: [
          { n: 0, x: -2.25, z: 0, vx: 0, vz: 0 },
          { n: 1, x, z, vx: 0, vz: 0 },
        ],
      });
      return game.stepPhysics();
    }, { x, z });
    expect(state.potted).toBe(1);
    expect(state.balls.some((ball) => ball.n === 1)).toBe(false);
  }
});

test('a scratched cue ball is returned to a valid ball-in-hand position', async ({ page }) => {
  await page.goto('/?test=1');
  await expect.poll(() => page.evaluate(() => Boolean(window.__SINUCACLUB_TEST__))).toBe(true);
  const state = await page.evaluate(() => {
    const game = window.__SINUCACLUB_TEST__;
    game.setGameState({
      shots: 1,
      balls: [
        { n: 0, x: -4.65, z: -2.4, vx: 0, vz: 0 },
        { n: 1, x: 2, z: 0, vx: 0, vz: 0 },
      ],
    });
    return game.stepPhysics();
  });
  const cueBall = state.balls.find((ball) => ball.n === 0);
  expect(state.ballInHand).toBe(true);
  expect(state.currentPlayer).toBe(2);
  expect(cueBall.x).toBeGreaterThan(-4.45);
  expect(Math.hypot(cueBall.x + 4.65, cueBall.z + 2.4)).toBeGreaterThanOrEqual(0.46);
});

test('side-spin slider applies spin to the cue ball at shot time', async ({ page }) => {
  await page.goto('/?test=1');
  await expect.poll(() => page.evaluate(() => Boolean(window.__SINUCACLUB_TEST__))).toBe(true);
  await page.locator('#spin').evaluate((input) => {
    input.value = '80';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.evaluate(() => {
    const game = window.__SINUCACLUB_TEST__;
    game.setGameState({
      balls: [{ n: 0, x: 0, z: 0, vx: 0, vz: 0 }],
    });
    game.setAim(-1, 0);
    game.strike();
  });
  const cueBall = await page.evaluate(() => window.__SINUCACLUB_TEST__.snapshot().balls[0]);
  expect(cueBall.spin).toBeGreaterThan(0);
  await expect(page.locator('#spinValue')).toHaveText('80');
});


test('the first ball to cross a pocket is used to assign open-table groups', async ({ page }) => {
  await page.goto('/?test=1');
  await expect.poll(() => page.evaluate(() => Boolean(window.__SINUCACLUB_TEST__))).toBe(true);
  const state = await page.evaluate(() => {
    const game = window.__SINUCACLUB_TEST__;
    game.setGameState({
      firstContact: 1,
      balls: [
        { n: 0, x: -2.25, z: 0, vx: 0, vz: 0 },
        // Ball 1 is already just inside the pocket radius (crossing time zero).
        { n: 1, x: -4.2, z: -2.4, vx: 0, vz: 0 },
        // Ball 9 is later in the array but crosses the same pocket during this step.
        { n: 9, x: -4.1, z: -2.4, vx: -20, vz: 0 },
      ],
    });
    game.stepPhysics(2);
    return game.snapshot();
  });
  expect(state.groups[1]).toBe('lisas');
  expect(state.groups[2]).toBe('listradas');
});

 
test('balls rebound outside the exact six pocket mouths instead of escaping through rectangular gaps', async ({ page }) => {
  await page.goto('/?test=1');
  await expect.poll(() => page.evaluate(() => Boolean(window.__SINUCACLUB_TEST__))).toBe(true);
  const cases = [
    { x: -4.65, z: -1.82, vx: -1, vz: 0, axis: 'x' },
    { x: 4.65, z: 1.82, vx: 1, vz: 0, axis: 'x' },
    { x: -0.62, z: -2.42, vx: 0, vz: -1, axis: 'z' },
    { x: 0.62, z: 2.42, vx: 0, vz: 1, axis: 'z' },
  ];
  for (const item of cases) {
    const ball = await page.evaluate((item) => {
      const game = window.__SINUCACLUB_TEST__;
      game.setGameState({ shots: 2, balls: [
        { n: 0, x: -2.25, z: 0, vx: 0, vz: 0 },
        { n: 1, x: item.x, z: item.z, vx: item.vx, vz: item.vz },
      ] });
      return game.stepPhysics().balls.find((entry) => entry.n === 1);
    }, item);
    expect(item.axis === 'x' ? ball.vx * item.vx : ball.vz * item.vz).toBeLessThan(0);
    expect(Math.abs(ball.x)).toBeLessThanOrEqual(4.65);
    expect(Math.abs(ball.z)).toBeLessThanOrEqual(2.42);
  }
});

test('a tap away from the cue ball does not create an aim or shoot', async ({ page }) => {
  await page.goto('/?test=1');
  const table = page.locator('#pool3d');
  await expect(table).toBeVisible();
  await table.scrollIntoViewIfNeeded();
  const box = await table.boundingBox();
  await page.mouse.click(box.x + box.width * 0.78, box.y + box.height * 0.5);
  const state = await page.evaluate(() => window.__SINUCACLUB_TEST__.snapshot());
  expect(state.aim).toBeNull();
  expect(state.shots).toBe(0);
});

test('a short tap on the cue ball does not arm a shot', async ({ page }) => {
  await page.goto('/?test=1');
  const table = page.locator('#pool3d');
  await expect(table).toBeVisible();
  await table.scrollIntoViewIfNeeded();
  const box = await table.boundingBox();
  const cue = await page.evaluate(() => window.__SINUCACLUB_TEST__.cueScreenPoint());
  await page.mouse.click(box.x + cue.x, box.y + cue.y);
  const state = await page.evaluate(() => window.__SINUCACLUB_TEST__.snapshot());
  expect(state.aim).toBeNull();
  expect(state.shots).toBe(0);
});

test('the break uses stronger calibrated power and reaches the rack', async ({ page }) => {
  await page.goto('/?test=1');
  await expect.poll(() => page.evaluate(() => Boolean(window.__SINUCACLUB_TEST__))).toBe(true);
  const result = await page.evaluate(() => {
    const game = window.__SINUCACLUB_TEST__;
    game.setGameState({ balls: [
      { n: 0, x: -2.25, z: 0, vx: 0, vz: 0 },
      ...[
        [1, 1.65, 0], [9, 1.944, -0.17], [2, 1.944, 0.17],
        [3, 2.238, -0.34], [8, 2.238, 0], [10, 2.238, 0.34],
        [11, 2.532, -0.51], [4, 2.532, -0.17], [12, 2.532, 0.17],
        [5, 2.532, 0.51], [6, 2.826, -0.68], [13, 2.826, -0.34],
        [7, 2.826, 0], [14, 2.826, 0.34], [15, 2.826, 0.68],
      ].map(([n, x, z]) => ({ n, x, z, vx: 0, vz: 0 })),
    ] });
    game.setAim(-4.65, 0);
    game.strike();
    return game.runUntilStopped(6000);
  });
  expect(result.shots).toBe(1);
  expect(result.firstContact).not.toBeNull();
  expect(result.simulationSteps).toBeLessThan(6000);
  expect(result.breakRailBallCount >= 4 || result.potted > 0).toBe(true);
});

test('scratched cue ball stays out of play until all object balls settle', async ({ page }) => {
  await page.goto('/?test=1');
  await expect.poll(() => page.evaluate(() => Boolean(window.__SINUCACLUB_TEST__))).toBe(true);
  const state = await page.evaluate(() => {
    const game = window.__SINUCACLUB_TEST__;
    game.setGameState({ shots: 1, balls: [
      { n: 0, x: -4.65, z: -2.4, vx: 0, vz: 0 },
      { n: 1, x: 1, z: 0, vx: 1.2, vz: 0 },
      { n: 2, x: 2, z: 0.5, vx: 0, vz: 0 },
    ] });
    game.stepPhysics(1);
    return game.runUntilStopped(2000);
  });
  const cue = state.balls.find((ball) => ball.n === 0);
  expect(state.ballInHand).toBe(true);
  expect(cue).toBeTruthy();
  expect(cue.x).toBeGreaterThan(-4.45);
  expect(Math.hypot(cue.x + 4.65, cue.z + 2.4)).toBeGreaterThanOrEqual(0.46);
  expect(state.balls.filter((ball) => ball.n !== 0).every((ball) =>
    Math.hypot(ball.x - cue.x, ball.z - cue.z) >= 0.339
  )).toBe(true);
});
