# Tamil MD Bot — WhatsApp Multi-Device bot (Pairing Code + Render)

QR scan vendaam. Oru web page la number podunga → 8-letter pairing code varum → phone la type pannunga → bot ready.
Library: [Baileys](https://github.com/WhiskeySockets/Baileys) v7 · Node 20+

---

## 1. GitHub la upload pannunga

1. github.com la oru **private** repo create pannunga (e.g. `whatsapp-md-bot`)
2. Indha zip-a extract panni, ulla irukkura **ella files-aiyum** repo-vin mela (root) upload pannunga. Folder onnum illa — ellaa files-um oru level la thaan irukkum. `node_modules`, `.env` upload pannadheenga.

## 2. Render la deploy

1. [render.com](https://render.com) → **New +** → **Web Service** → unga repo-va select pannunga
   (or **Blueprint** select pannina `render.yaml` automatic-aa use aagum)
2. Settings:
   - **Runtime**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance type**: Free
3. **Environment Variables** add pannunga:

| Key | Value |
|---|---|
| `OWNER_NUMBER` | `919876543210` (country code + number, + illama) |
| `OWNER_NAME` | unga peru |
| `PAIR_PASSWORD` | oru password (recommended — stranger pair panna koodaadhu) |
| `NODE_VERSION` | `22` |

4. **Create Web Service** → deploy mudiyara varaikkum wait pannunga (2–4 min)

## 3. Pairing code vaangi link pannunga

1. Render la mela irukkura URL-a open pannunga (e.g. `https://whatsapp-md-bot.onrender.com`)
2. Unga WhatsApp number podunga (country code oda) → **Get pairing code**
3. Phone la: **WhatsApp → Settings → Linked devices → Link a device → Link with phone number instead** → code-a type pannunga
4. Link aanadhum bot **unga own number chat (Message yourself)** oru **SESSION_ID** anuppum (`MDBOT~...` nu aarambikkum)

## 4. SESSION_ID save pannunga (romba mukkiyam!)

Render free plan la disk **temporary** — restart/redeploy aana login poidum. So:

1. SESSION_ID message-a full-aa copy pannunga
2. Render → **Environment** → `SESSION_ID` = (paste) → **Save**
3. Bot restart aagi, ini eppavum automatic-aa login aagum

> ⚠️ SESSION_ID yaarukkum share pannadheenga. Adhu unga WhatsApp-ku full access. Leak aana: phone → Linked devices → bot device-a **Log out** pannunga.

## 5. Bot use pannunga

Edhavadhu chat la `.menu` nu anuppunga.

| Category | Commands |
|---|---|
| General | `.menu` `.ping` `.alive` `.runtime` `.owner` |
| Media | `.play <song name>` `.sticker` (image ku reply) `.toimg` (sticker ku reply) |
| Group (admin) | `.tagall` `.hidetag` `.kick` `.add` `.promote` `.demote` `.mute` `.unmute` `.link` `.setname` `.setdesc` `.groupinfo` |
| Fun | `.joke` `.quote` `.dice` `.flip` `.8ball` `.calc` |
| Owner | `.mode public/private` `.restart` `.broadcast` |

Group commands work aaga, **bot-a group admin aakkanum**.

### Puthu command add panna
Pudhu file create pannunga, peru `cmd-` nu aarambikkanum (e.g. `cmd-hi.js`):
```js
export default [{
  name: 'hi', alias: ['hello'], category: 'fun', desc: 'Say hi',
  // group: true, admin: true, botAdmin: true, owner: true  ← optional rules
  async run({ reply, sender }) { await reply('Vanakkam! 🙏') }
}]
```

## .play (song) — YouTube block pathi

`.play kannana kanne` → YouTube la search panni audio anuppum (max 10 min, 20 MB). Bot yt-dlp-a GitHub la irundhu thaane download panni 12 hrs-ku oru thadava update pannikkum.

**Mukkiyam:** YouTube, cloud servers-a (Render shared IP) adikkadi "Sign in to confirm you're not a bot" nu block pannum. Apdi aana `.play` work aagaadhu. Ippo options:
- Konjam neram kazhichu thirumba try pannunga (sila neram IP unblock aagum).
- `YT_COOKIES` env: oru **throwaway Google account** la YouTube login panni, cookies.txt (Netscape format) export panni, content-a paste pannunga. 2 vaaram la expire aagum, account-ku ban risk irukku — main account use pannadheenga.
- Bot-a unga own PC / Termux / VPS la run pannunga (home IP la block aagaadhu).

Render staff, yt-dlp use panradhu avanga Acceptable Use Policy-ku against-aa irukkalaam nu sollirukkaanga. YouTube Terms-ku against-um, copyrighted songs-a group la share panradhum unga responsibility. Personal use-ku mattum vechukkunga.

## Free plan notes

- Render free service 15 min traffic illaina **sleep** aagum. Bot Render-oda URL-a 10 min-ku oru thadava thaane ping pannikkum (`RENDER_EXTERNAL_URL` automatic). Innum vera uptime vennum-naa [UptimeRobot](https://uptimerobot.com) la `https://<unga-app>.onrender.com/health` ping set pannunga.
- Free plan 750 hrs/month — oru service 24×7 odinaalum podhum.
- Redeploy nadakkum bodhu 2 instance konjam neram overlap aagalaam; bot "connection replaced" paathu 30 sec wait panni thirumba connect aagum.

## Troubleshooting

| Problem | Solution |
|---|---|
| "Couldn't link device" / code work aagala | Number sariyaa (country code oda) irukka paarunga; phone la WhatsApp latest version; puthu code vaangi 1–2 nimidathukkulla type pannunga |
| Restart aana login poiduchu | `SESSION_ID` Render env la save pannala |
| Log la `loggedOut` | Phone la bot device remove pannitteenga → SESSION_ID delete panni thirumba pair pannunga |
| `.play` work aagala | Mela irukkura ".play pathi" section paarunga — mostly YouTube block |
| Bot reply pannala | `MODE=private` irukka? Prefix `.` sariyaa? Render **Logs** paarunga |

## Run locally
```bash
npm install
cp .env.example .env     # fill values
node --env-file=.env index.js
# open http://localhost:3000
```

## Note
Idhu unofficial library. Spam/bulk messaging pannina WhatsApp ban pannalaam — main number-ku badhila second number use pannunga, `.broadcast` kammiyaa use pannunga.
