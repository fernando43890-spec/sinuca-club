import { expect, test } from '@playwright/test';

test('home page loads and starts the 3D table', async ({ page }) => {
  const errors = [];
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/?test=1');
  await expect(page.getByRole('heading', { name: /Respeite a mesa/ })).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(window.__SINUCACLUB_TEST__)), { timeout: 30_000 }).toBe(true);
  await expect(page.locator('#pool3d')).toBeVisible();
  expect(errors).toEqual([]);
  expect(consoleErrors).toEqual([]);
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

  await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.52, box.y + box.height * 0.5, { steps: 4 });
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

  for (const [width, height] of [[360, 740], [390, 844], [768, 1024], [1366, 900]]) {
    await page.setViewportSize({ width, height });
    const layout = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth,
      tableWidth: document.querySelector('#pool3d').getBoundingClientRect().width,
    }));
    expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
    expect(layout.tableWidth).toBeGreaterThan(0);
    expect(layout.tableWidth).toBeLessThanOrEqual(layout.viewportWidth);
  }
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
        { n: 0, x: -4.65, z: -2.4, vx: 0, vz: 0, topSpin: 1 },
        { n: 1, x: 2, z: 0, vx: 0, vz: 0 },
      ],
    });
    return game.stepPhysics(2);
  });
  const cueBall = state.balls.find((ball) => ball.n === 0);
  expect(state.ballInHand).toBe(true);
  expect(state.currentPlayer).toBe(2);
  expect(cueBall.x).toBeGreaterThan(-4.45);
  expect(Math.hypot(cueBall.x + 4.65, cueBall.z + 2.4)).toBeGreaterThanOrEqual(0.46);
  expect(cueBall.topSpin).toBe(0);
});

test('side-spin slider applies spin to the cue ball at shot time', async ({ page }) => {
  await page.goto('/?test=1');
  await expect.poll(() => page.evaluate(() => Boolean(window.__SINUCACLUB_TEST__))).toBe(true);
  await page.locator('#spin').evaluate((input) => {
    input.value = '80';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('#topSpin').evaluate((input) => {
    input.value = '50';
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
  expect(cueBall.topSpin).toBeGreaterThan(0);
  await expect(page.locator('#spinValue')).toHaveText('80');
  await expect(page.locator('#topSpinValue')).toHaveText('50');
});

test('top-spin and back-spin change cue-ball follow-through after contact', async ({ page }) => {
  await page.goto('/?test=1');
  await expect.poll(() => page.evaluate(() => Boolean(window.__SINUCACLUB_TEST__))).toBe(true);
  const results = await page.evaluate(() => {
    const game = window.__SINUCACLUB_TEST__;
    const velocityAfterContact = (topSpin) => {
      game.setGameState({
        shots: 2,
        balls: [
          { n: 0, x: -0.171, z: 0, vx: 1, vz: 0, topSpin },
          { n: 1, x: 0, z: 0, vx: 0, vz: 0 },
        ],
      });
      return game.stepPhysics().balls[0].vx;
    };
    return {
      backSpin: velocityAfterContact(-1),
      neutral: velocityAfterContact(0),
      topSpin: velocityAfterContact(1),
    };
  });

  expect(results.topSpin).toBeGreaterThan(results.neutral);
  expect(results.backSpin).toBeLessThan(results.neutral);
});

test('low-capability devices use the reduced rendering profile', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, get: () => 2 });
    Object.defineProperty(navigator, 'deviceMemory', { configurable: true, get: () => 2 });
  });
  await page.goto('/?test=1');
  await expect.poll(() => page.evaluate(() => Boolean(window.__SINUCACLUB_TEST__)), { timeout: 30_000 }).toBe(true);
  const profile = await page.evaluate(() => window.__SINUCACLUB_TEST__.snapshot().renderProfile);
  expect(profile.tier).toBe('low');
  expect(profile.targetFps).toBe(30);
  expect(profile.pixelRatio).toBeLessThanOrEqual(1);
  expect(profile.shadowMapSize).toBe(512);
  expect(profile.shadows).toBe(false);
  expect(profile.textureSize).toBe(256);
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
