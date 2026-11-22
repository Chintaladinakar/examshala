# Local-only environment for verification against the embedded Postgres in scratchpad/localdb.
export DATABASE_URL="postgresql://edusphere:edusphere@localhost:54329/edusphere"
export DBPOST_uri="postgresql://edusphere:edusphere@localhost:54329/edusphere"
export JWT_SECRET="local-dev-only-secret-not-for-production-0123456789"
export NEXT_PUBLIC_API_BASE_URL="http://localhost:5102"
export FRONTEND_URL="http://localhost:3102"
export APP_URL="http://localhost:3102"
export PORT=5102
export NODE_ENV=development
export UPLOADS_DIR="C:/Users/dino/AppData/Local/Temp/claude/648ee88866c081b6/8559a0b7-250e-4a65-961a-d1015fcfda7d/scratchpad/uploads"
export LOG_LEVEL=warn
# Never send real email from local verification runs (backend/.env holds real Gmail creds).
export GMAIL_USER=""
export GMAIL_APP_PASSWORD=""
export MAIL_FROM=""
export MAIL_REPLY_TO=""
