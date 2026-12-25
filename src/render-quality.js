export function getRenderProfile({
  viewportWidth,
  devicePixelRatio = 1,
  hardwareConcurrency = 8,
  deviceMemory = 8,
}) {
  const lowPower = hardwareConcurrency <= 4 || deviceMemory <= 4;
  const mobile = viewportWidth <= 700;
  const tier = lowPower ? 'low' : mobile ? 'balanced' : 'high';
  const maxPixelRatio = lowPower ? 1 : mobile ? 1.25 : 1.7;

  return {
    tier,
    targetFps: lowPower ? 30 : 60,
    pixelRatio: Math.min(devicePixelRatio, maxPixelRatio),
    maxPixelRatio,
    shadowMapSize: lowPower ? 512 : mobile ? 1024 : 2048,
    shadows: !lowPower,
    antialias: !lowPower,
    textureSize: lowPower ? 256 : 512,
  };
}
