# Cheltuieli

**Aplicația:** https://scobelu09-lgtm.github.io/cheltuieli/ (deschide în Safari pe iPhone → Partajează → „Adaugă pe ecranul principal”)

Aplicație web pentru iPhone, instalabilă pe ecranul principal (PWA). Ține evidența cheltuielilor și abonamentelor, personal și pentru firmă (SRL). Se uită la ce urmează și îți face recomandări.

- **Datele stau doar pe telefon** (IndexedDB). Nu există server și nici cont.
- **Merge offline** după prima deschidere.
- **Backup:** Setări → „Exportă backup”. Salvează fișierul în Fișiere sau iCloud Drive.

## Ce face
Aplicația are **trei conturi**, pe care le schimbi din butonul din stânga sus: 👤 Personal, 🏢 Firmă (SRL) și 📊 Total. Fiecare cont își vede doar datele lui. Total le arată împreună, fiecare cu eticheta contului.

- **Firmă:**
  - în prima zi a lunii te întreabă cât a încasat firma luna trecută;
  - **Retrageri:** calculează dividendele (impozit 16%, CASS pe praguri, cât îți rămâne în mână), iar suma netă ajunge automat la Personal;
  - **Taxe:** impozit micro pe trimestre, plafonul și impozitul pe dividende de plătit;
  - **Obiective** proprii firmei.
- **Acasă:**
  - cât îți rămâne liber până la următorul salariu și cât poți cheltui pe zi;
  - recomandări (plăți mari care vin, bugete, obiective, impozit micro);
  - lista „Ce urmează”;
  - întrebări despre plățile lunare pe care le-a observat (obiceiuri).
- **Statistici:** pe ce s-au dus banii în fiecare lună, plus venituri vs. cheltuieli pe ultimele 12 luni.
- **Plăți → Credite:**
  - rata trece automat la cheltuieli în ziua scadenței;
  - vezi câte rate mai ai, cât mai ai de plătit și când termini;
  - cât din salariu se duce pe rate (recomandat sub 40%).
- **Plăți → Abonamente:**
  - costul lunar real și cel anual;
  - trecerea automată la cheltuieli în ziua plății;
  - export în Calendar (.ics), cu alarmă cu 3 zile înainte.
- **Economii:** obiective, bugete pe categorii și regula 50/30/20.
- **Firmă:** încasări, profit și estimarea taxelor SRL (micro 1%, dividende 16%, CASS). Cotele se pot modifica din Setări.

## Rulare pe calculator
```
npm start        # http://localhost:5173
npm test         # testele pentru calcule
npm run icons    # regenerează iconițele
```

## Publicare pe iPhone (GitHub Pages, gratuit)
PWA-ul are nevoie de HTTPS ca să meargă offline pe iPhone. GitHub Pages ți-l oferă gratuit.

1. Fă-ți un cont pe github.com.
2. Creează un repository nou, de exemplu `cheltuieli`. Poate fi public: în el e doar codul aplicației, nu datele tale.
3. Urcă fișierele din acest folder, fie cu `git push`, fie cu „Add file → Upload files” pe site.
4. Mergi la Settings → Pages → Source: „Deploy from a branch”, branch `main`, folder `/ (root)` → Save.
5. După 1–2 minute aplicația e la `https://<utilizator>.github.io/cheltuieli/`.
6. Pe iPhone, deschide link-ul în **Safari**, apoi Partajează → **„Adaugă pe ecranul principal”**.

### Actualizări
La fiecare modificare, crește `VERSION` în `sw.js` și urcă din nou fișierele. Telefonul ia versiunea nouă data viitoare când deschizi aplicația cu internet.
