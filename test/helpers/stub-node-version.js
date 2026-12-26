// Preloaded with `node --import`: replaces process.version with PHW_TEST_NODE_VERSION before phw runs,
// so the NODE line of `phw status` can be exercised as an older node would see it. Tests only.
const wanted = process.env.PHW_TEST_NODE_VERSION;
if (wanted) Object.defineProperty(process, 'version', { value: wanted, configurable: true });
