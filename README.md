# Monorepo for kartkatalogen.

Består av [backend/](backend) (Kotlin/Ktor, Java 25) og [frontend/](frontend) (Next.js).

## Kjøre lokalt

### Miljøvariabler

Kopier eksempelfilene .env.example til .env på samme lokasjon og fyll de ut med rette verdier.

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

### Alt i Docker (anbefalt)

```bash
docker compose up --build
# eller med automatisk rebuild ved endringer:
docker compose watch
```

- Backend: http://localhost:8080
- Frontend: http://localhost:3000/beta
- Frontend bak tilgangsstyring (ztoperator): http://localhost:8000/beta

Ztoperator trenger i tillegg filen `local/ztoperator/.env`.

### Uten Docker

Backend (krever JDK 25):

```bash
cd backend
./gradlew run
```

Frontend (krever Node.js):

```bash
cd frontend
npm install
npm run dev
```

Frontend kjører da på http://localhost:3000. Sett `API_BASE=http://localhost:8080` i `frontend/.env`.