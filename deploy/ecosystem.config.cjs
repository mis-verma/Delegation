const os = require('node:os');
const path = require('node:path');

const siteRoot = path.join(os.homedir(), 'htdocs', 'api.karyaos.in');

module.exports = {
  apps: [
    {
      name: 'karya-server',
      script: 'dist/server.js',
      cwd: siteRoot,
      exec_mode: 'fork',
      instances: 1,
      env: {
        NODE_ENV: 'production',
        UV_THREADPOOL_SIZE: '8',
      },
      max_memory_restart: '900M',
      min_uptime: 20000,
      max_restarts: 10,
      restart_delay: 2000,
      kill_timeout: 30000,
      out_file: path.join(os.homedir(), 'logs', 'karya-server-out.log'),
      error_file: path.join(os.homedir(), 'logs', 'karya-server-error.log'),
      time: true,
    },
    {
      // Remote MCP server for Claude (mcp/). Reached at https://mcp.karyaos.in through a CloudPanel reverse proxy
      // site pointing at 127.0.0.1:8787. It talks to the API on localhost so sign-in rate limits see the person's IP.
      name: 'karya-mcp',
      script: 'dist/http.js',
      cwd: path.join(siteRoot, 'mcp'),
      exec_mode: 'fork',
      instances: 1,
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: '8787',
        MCP_PUBLIC_URL: 'https://mcp.karyaos.in',
        KARYA_API_URL: 'http://127.0.0.1:5050',
      },
      max_memory_restart: '300M',
      min_uptime: 10000,
      max_restarts: 10,
      restart_delay: 2000,
      out_file: path.join(os.homedir(), 'logs', 'karya-mcp-out.log'),
      error_file: path.join(os.homedir(), 'logs', 'karya-mcp-error.log'),
      time: true,
    },
  ],
};
