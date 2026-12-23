import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_DIR = path.resolve(__dirname, '..', '..', 'backend-gas');

function cloneCell(val) {
  if (val instanceof Date) return new Date(val.getTime());
  if (typeof val === 'string' && val.startsWith("'")) return val.slice(1);
  return val;
}

class MockRange {
  constructor(sheet, r1, c1, numRows, numCols) {
    this.sheet = sheet;
    this.r1 = r1;
    this.c1 = c1;
    this.numRows = numRows;
    this.numCols = numCols;
  }

  getValues() {
    const out = [];
    for (let r = 0; r < this.numRows; r += 1) {
      const rowArr = this.sheet._rows[this.r1 - 1 + r] || [];
      const rowOut = [];
      for (let c = 0; c < this.numCols; c += 1) {
        const val = rowArr[this.c1 - 1 + c];
        rowOut.push(val === undefined ? '' : cloneCell(val));
      }
      out.push(rowOut);
    }
    return out;
  }

  setValues(values) {
    for (let r = 0; r < values.length; r += 1) {
      const targetRowIdx = this.r1 - 1 + r;
      while (this.sheet._rows.length <= targetRowIdx) {
        this.sheet._rows.push([]);
      }
      const row = this.sheet._rows[targetRowIdx];
      for (let c = 0; c < values[r].length; c += 1) {
        row[this.c1 - 1 + c] = cloneCell(values[r][c]);
      }
    }
    return this;
  }

  setValue(value) {
    return this.setValues([[value]]);
  }
}

class MockSheet {
  constructor(name) {
    this.name = name;
    this._rows = [];
    this.frozenRows = 0;
    this.readCalls = 0;
    this.writeCalls = 0;
  }

  getName() {
    return this.name;
  }

  getLastRow() {
    return this._rows.length;
  }

  getLastColumn() {
    let maxCol = 0;
    for (const r of this._rows) {
      if (r.length > maxCol) maxCol = r.length;
    }
    return maxCol;
  }

  getDataRange() {
    this.readCalls += 1;
    const rows = Math.max(1, this.getLastRow());
    const cols = Math.max(1, this.getLastColumn());
    return new MockRange(this, 1, 1, rows, cols);
  }

  getRange(r1, c1, numRows = 1, numCols = 1) {
    this.writeCalls += 1;
    return new MockRange(this, r1, c1, numRows, numCols);
  }

  appendRow(arr) {
    this.writeCalls += 1;
    this._rows.push(arr.map(cloneCell));
    return this;
  }

  deleteRow(rowNum) {
    this.writeCalls += 1;
    if (rowNum >= 1 && rowNum <= this._rows.length) {
      this._rows.splice(rowNum - 1, 1);
    }
    return this;
  }

  setFrozenRows(n) {
    this.frozenRows = n;
  }

  clear() {
    this._rows = [];
  }
}

class MockSpreadsheet {
  constructor(id, name) {
    this.id = id;
    this.name = name;
    this._sheets = [new MockSheet('Sheet1')];
  }

  getId() {
    return this.id;
  }

  getName() {
    return this.name;
  }

  getSheetByName(name) {
    return this._sheets.find((s) => s.name === name) || null;
  }

  insertSheet(name) {
    const existing = this.getSheetByName(name);
    if (existing) throw new Error(`Sheet "${name}" already exists`);
    const sh = new MockSheet(name);
    this._sheets.push(sh);
    return sh;
  }

  getSheets() {
    return [...this._sheets];
  }

  deleteSheet(sheet) {
    this._sheets = this._sheets.filter((s) => s !== sheet);
  }
}

export function createGasTestSandbox(initialProps = {}, options = {}) {
  const spreadsheets = new Map();
  const activeSs = new MockSpreadsheet('ss_mock_test_001', 'PrayForOurTeam_TEST_DB');
  spreadsheets.set(activeSs.getId(), activeSs);

  const scriptProps = new Map(Object.entries(initialProps));
  const scriptCache = new Map();
  const lockMetrics = { waitCalls: 0, tryCalls: 0, releaseCalls: 0, activeDepth: 0 };
  const fetchCalls = [];
  const sleepCalls = [];
  const triggers = [];
  let fetchHandler =
    typeof options.fetchHandler === 'function'
      ? options.fetchHandler
      : (url) => ({
          code: 200,
          text: JSON.stringify(
            url.includes('oauth2.googleapis.com/token')
              ? { access_token: 'mock_fcm_oauth_token', expires_in: 3600 }
              : { name: 'projects/test/messages/msg_' + crypto.randomUUID().slice(0, 8) }
          ),
        });

  const Utilities = {
    DigestAlgorithm: { SHA_256: 'SHA_256' },
    Charset: { UTF_8: 'UTF_8' },
    getUuid() {
      return crypto.randomUUID();
    },
    formatDate(dateObj, timeZone, format) {
      const dt = dateObj instanceof Date ? dateObj : new Date(dateObj);
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: timeZone || 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).formatToParts(dt);
      const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
      if (format === 'yyyy-MM-dd') return `${m.year}-${m.month}-${m.day}`;
      return `${m.year}-${m.month}-${m.day} ${m.hour}:${m.minute}:${m.second}`;
    },
    computeDigest(_alg, input) {
      const buf = crypto.createHash('sha256').update(String(input), 'utf8').digest();
      const signed = [];
      for (const b of buf) {
        signed.push(b >= 128 ? b - 256 : b);
      }
      return signed;
    },
    base64EncodeWebSafe(input) {
      let buf;
      if (Array.isArray(input)) {
        buf = Buffer.from(input.map((b) => (b < 0 ? b + 256 : b)));
      } else {
        buf = Buffer.from(String(input), 'utf8');
      }
      return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
    },
    computeRsaSha256Signature(value, pemKey) {
      let sigBuf;
      try {
        const signer = crypto.createSign('RSA-SHA256');
        signer.update(String(value), 'utf8');
        signer.end();
        sigBuf = signer.sign(String(pemKey));
      } catch {
        sigBuf = crypto.createHmac('sha256', String(pemKey)).update(String(value)).digest();
      }
      return Array.from(sigBuf, (b) => (b >= 128 ? b - 256 : b));
    },
    sleep(ms) {
      sleepCalls.push(Number(ms || 0));
    },
  };

  const sandbox = {
    console,
    Logger: { log: () => {} },
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    SpreadsheetApp: {
      getActiveSpreadsheet: () => activeSs,
      openById: (id) => {
        if (!spreadsheets.has(id)) throw new Error(`Spreadsheet not found: ${id}`);
        return spreadsheets.get(id);
      },
      create: (name) => {
        const ss = new MockSpreadsheet(`ss_${spreadsheets.size + 1}`, name);
        spreadsheets.set(ss.getId(), ss);
        return ss;
      },
      flush: () => {},
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (scriptProps.has(k) ? scriptProps.get(k) : null),
        setProperty: (k, v) => scriptProps.set(String(k), String(v)),
        deleteProperty: (k) => scriptProps.delete(String(k)),
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => {
          const hit = scriptCache.get(k);
          if (!hit) return null;
          if (hit.exp && Date.now() > hit.exp) {
            scriptCache.delete(k);
            return null;
          }
          return hit.val;
        },
        put: (k, val, ttlSec = 600) => {
          scriptCache.set(String(k), {
            val: String(val),
            exp: Date.now() + Number(ttlSec) * 1000,
          });
        },
        remove: (k) => scriptCache.delete(String(k)),
      }),
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {
          lockMetrics.waitCalls += 1;
          lockMetrics.activeDepth += 1;
        },
        tryLock: () => {
          lockMetrics.tryCalls += 1;
          lockMetrics.activeDepth += 1;
          return true;
        },
        releaseLock: () => {
          lockMetrics.releaseCalls += 1;
          if (lockMetrics.activeDepth > 0) lockMetrics.activeDepth -= 1;
        },
      }),
    },
    UrlFetchApp: {
      fetch: (url, reqOpts = {}) => {
        const depth = lockMetrics.activeDepth;
        fetchCalls.push({ url, options: reqOpts, lockDepthAtCall: depth, ts: Date.now() });
        const out = fetchHandler(url, reqOpts) || { code: 200, text: '{}' };
        return {
          getResponseCode: () => Number(out.code || 200),
          getContentText: () => String(out.text || ''),
        };
      },
      fetchAll: (requests = []) =>
        requests.map((req) => {
          const url = typeof req === 'string' ? req : req.url;
          const depth = lockMetrics.activeDepth;
          fetchCalls.push({ url, options: req, lockDepthAtCall: depth, ts: Date.now() });
          const out = fetchHandler(url, req) || { code: 200, text: '{}' };
          return {
            getResponseCode: () => Number(out.code || 200),
            getContentText: () => String(out.text || ''),
          };
        }),
    },
    ScriptApp: {
      getProjectTriggers: () => [...triggers],
      deleteTrigger: (t) => {
        const idx = triggers.indexOf(t);
        if (idx !== -1) triggers.splice(idx, 1);
      },
      newTrigger: (fnName) => ({
        timeBased: () => ({
          everyMinutes: (mins) => ({
            create: () => {
              const trig = {
                id: 'trg_' + triggers.length,
                fnName,
                everyMinutes: mins,
                getHandlerFunction: () => fnName,
              };
              triggers.push(trig);
              return trig;
            },
          }),
        }),
      }),
      getOAuthToken: () => 'mock_script_oauth_token',
    },
    Utilities,
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (str) => ({
        _text: str,
        _mime: 'text/plain',
        setMimeType(mime) {
          this._mime = mime;
          return this;
        },
        getContent() {
          return this._text;
        },
      }),
    },
  };

  vm.createContext(sandbox);
  const codeGs = fs.readFileSync(path.join(BACKEND_DIR, 'Code.gs'), 'utf8');
  const migGs = fs.readFileSync(path.join(BACKEND_DIR, 'Migration.gs'), 'utf8');
  const fixGs = fs.readFileSync(path.join(__dirname, 'testFixtures.gs'), 'utf8');
  vm.runInContext(codeGs, sandbox, { filename: 'Code.gs' });
  vm.runInContext(migGs, sandbox, { filename: 'Migration.gs' });
  vm.runInContext(fixGs, sandbox, { filename: 'testFixtures.gs' });

  function callDoPost(action, token = '', payload = {}) {
    const out = sandbox.doPost({
      postData: {
        contents: JSON.stringify({ action, token, payload }),
      },
    });
    return JSON.parse(out.getContent());
  }

  return {
    sandbox,
    activeSs,
    scriptProps,
    scriptCache,
    lockMetrics,
    fetchCalls,
    sleepCalls,
    triggers,
    setFetchHandler(fn) {
      fetchHandler = fn;
    },
    callDoPost,
  };
}
