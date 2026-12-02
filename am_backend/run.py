import os
import uvicorn
from app.config.settings import settings

if __name__ == "__main__":
    is_dev = settings.ENVIRONMENT == "development" and os.getenv("PM2_HOME") is None
    host = os.getenv("HOST", "0.0.0.0" if is_dev else "127.0.0.1")
    port = int(os.getenv("PORT", "8005"))
    uvicorn.run(
        "main:app",
        host=host,
        port=port,
        reload=is_dev,
    )
