module.exports = {
  apps: [
    {
      name: "vigilo-am-backend",
      cwd: "/home/ubuntu/Vigilo_Area_Manager/am_backend",
      script: "/home/ubuntu/Vigilo_Area_Manager/am_backend/venv/bin/uvicorn",
      args: "main:app --host 127.0.0.1 --port 8005 --workers 2 --proxy-headers",
      interpreter: "none",
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "512M",
      env: {
        ENVIRONMENT: "production",
        PYTHONUNBUFFERED: "1"
      }
    }
  ]
};
