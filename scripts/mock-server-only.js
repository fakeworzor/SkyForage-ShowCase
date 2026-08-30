// mock-server-only.js — stub out the server-only package for CLI scripts
try {
  const serverOnlyPath = require.resolve("server-only");
  require.cache[serverOnlyPath] = {
    id: serverOnlyPath,
    filename: serverOnlyPath,
    exports: {},
    loaded: true,
    path: require("path").dirname(serverOnlyPath),
    paths: [],
    children: [],
  };
} catch {}
