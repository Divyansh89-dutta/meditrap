module.exports = function (api) {
  api.cache(true);
  return {
    // zustand v5's ESM build references import.meta.env, which Metro's web bundle can't parse without this.
    presets: [["babel-preset-expo", { unstable_transformImportMeta: true }]],
  };
};
