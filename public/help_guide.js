/* =====================================================================
 * UMAPATI GREENEQUIP INDIA LLP — Complete Gujarati User Guide & Demo
 * 1st-to-Last Step-by-Step Handbook with Demo Examples & A4 PDF Print
 * ===================================================================== */

(function () {
  function guideBodyHtml() {
    return `
      <div class="ug-doc">
        <div class="ug-cover">
          <div style="font-size:11px; letter-spacing:1.2px; font-weight:800; color:#34d399; text-transform:uppercase;">સંપૂર્ણ ગુજરાતી તાલીમ માર્ગદર્શિકા (SOP)</div>
          <h1 style="margin:4px 0;">Umapati Greenequip India LLP</h1>
          <p style="margin:0; opacity:0.9;">Stock • FIFO Lot • Sub-Lot Pieces (/1,/2,/3) • 5 Workflows • Monthly Physical Check • A4 6-Sticker ERP</p>
          <div style="margin-top:8px; font-size:12px; color:#cbd5e1;">નવા કર્મચારીઓ માટે 1 થી છેલ્લા સ્ટેપ સુધી — Demo ઉદાહરણો અને Checklists સાથે</div>
        </div>

        <div class="ug-toc no-print">
          <strong>ઝડપી વિષય સૂચિ:</strong>
          <a href="#ug-s0">0. શરૂઆત</a>
          <a href="#ug-s1">1. Items</a>
          <a href="#ug-s2">2. Inward</a>
          <a href="#ug-s3">3. Pieces (/1,/2)</a>
          <a href="#ug-s4">4. FIFO Outward</a>
          <a href="#ug-s5">5. Edit/Void</a>
          <a href="#ug-s6">6. 5 Workflows</a>
          <a href="#ug-s7">7. A4 Stickers</a>
          <a href="#ug-s8">8. Ledger</a>
          <a href="#ug-s9">9. Monthly Check</a>
          <a href="#ug-s10">10. PIN &amp; Backup</a>
          <a href="#ug-s11">11. ભૂલોથી બચો</a>
        </div>

        <section id="ug-s0" class="ug-sec">
          <h2>0. શરૂઆત — App ક્યાં અને કેવી રીતે વાપરવી</h2>
          <ul>
            <li><strong>ઓનલાઈન Web App (PC / Laptop / Mobile):</strong> Chrome અથવા Safari માં live link ખોલો → Top bar પર <strong>Install / Share</strong> (અથવા Mobile Menu ⋮ → <em>Add to Home Screen</em>) દબાવી app install કરી લો.</li>
            <li><strong>ઓફિસ LAN / Wi-Fi Mode:</strong> PC પર <code>START_APP.bat</code> ચાલુ રાખો. PC નો SQLite data (<code>angreez_stock.db</code>) એક જ Wi-Fi પરના બધા ફોન/લેપટોપ પર <strong>એકસાથે live</strong> share થાય છે.</li>
            <li><strong>Standalone / Browser Mode:</strong> જ્યારે server બંધ હોય ત્યારે પણ એપ બ્રાઉઝરમાં offline ચાલે છે (data એ device માં save થાય — બીજા ફોનમાં લેવા <strong>Settings → Backup/Restore JSON</strong> વાપરવું).</li>
            <li><strong>ખાસ ટીપ:</strong> નવું update આવે ત્યારે PC માં <strong><code>Ctrl + Shift + R</code></strong> દબાવી એક વાર hard-refresh કરી લો.</li>
          </ul>
        </section>

        <section id="ug-s1" class="ug-sec">
          <h2>1. Items Master (<code>Items</code> ટેબ) — નવી વસ્તુ બનાવવી</h2>
          <p>કોઈપણ નવી વસ્તુનો stock દાખલ કરતાં પહેલાં તેનું <strong>Item Master</strong> હોવું જરૂરી છે.</p>
          <div class="ug-demo">
            <strong>📌 Demo ઉદાહરણ — Shade Net ઉમેરવી:</strong>
            <table class="ug-mini">
              <tr><th>ફિલ્ડ</th><th>શું લખવું</th><th>સમજૂતી</th></tr>
              <tr><td>SKU Code *</td><td><code>DEMO-NET-01</code></td><td>Category પસંદ કરતાં Auto-SKU બને (બદલી પણ શકાય).</td></tr>
              <tr><td>Item Name *</td><td><code>Demo Shade Net 4.2m 100 GSM</code></td><td>સ્પષ્ટ size, color, GSM લખો.</td></tr>
              <tr><td>Category *</td><td><code>NET</code> / <code>TD</code> / <code>HW</code> / <code>FAST</code> / <code>WIRE</code></td><td>Group કરવા અને filter માટે.</td></tr>
              <tr><td>Default Work Type</td><td><code>TD</code> (Trading)</td><td>સીધો ખરીદ-વેચાણ/stock માટે હંમેશાં <strong>TD</strong> રાખવું.</td></tr>
              <tr><td>Primary Unit *</td><td><code>Mtr</code> (કે <code>Nos</code> / <code>Kg</code>)</td><td>જે એકમમાં કુલ stock ગણવો હોય તે.</td></tr>
              <tr><td>Pack / Alt Unit</td><td><code>Roll</code> (કે <code>Box</code> / <code>Bag</code> / <code>Packet</code>)</td><td>એક પેકિંગનો પ્રકાર.</td></tr>
              <tr><td>Qty per 1 Pack</td><td><code>100</code></td><td>એટલે <strong>1 Roll = 100 Mtr</strong> (સ્ટીકર પર છપાશે!).</td></tr>
              <tr><td>HSN / Rack / Min Stock</td><td><code>5608</code> / <code>NET-A</code> / <code>200</code></td><td>Min Stock કરતાં ઓછો stock હોય તો Home પર લાલ Alert આવશે.</td></tr>
            </table>
          </div>
          <p class="ug-note">⚠️ <strong>યાદ રાખો:</strong> જે Item માં lot બની ચૂક્યો હોય તેને Delete નહીં કરી શકાય (માત્ર Edit થશે).</p>
        </section>

        <section id="ug-s2" class="ug-sec">
          <h2>2. Stock Inward (<code>+ Inward</code> ટેબ) — નવો Lot અને Sticker</h2>
          <p>નવો માલ આવે ત્યારે હંમેશાં <strong>નવો Lot</strong> બનાવવો — જૂના અને નવા માલને ક્યારેય ભેગો (mix) ન કરવો.</p>
          <div class="ug-demo">
            <strong>📌 Demo ઉદાહરણ — 10 Roll × 100 Mtr + 35 Mtr Loose:</strong>
            <ol>
              <li><strong>Stock Item:</strong> <code>Demo Shade Net 4.2m 100 GSM</code> પસંદ કરો (Workflow, Rack, Unit, Pack auto ભરાઈ જશે).</li>
              <li><strong>Pack Type:</strong> <code>Roll</code> | <strong>Qty per 1 Pack:</strong> <code>100</code> | <strong>Full Packs:</strong> <code>10</code> | <strong>Loose Qty:</strong> <code>35</code>.</li>
              <li><strong>Total Inward Qty:</strong> આપોઆપ <strong><code>1035</code></strong> ગણાઈ જશે! (<code>10 × 100 + 35</code>).</li>
              <li><strong>Supplier / Bill # / Rack / Date:</strong> સાચી તારીખ નાખો — એ તારીખ પ્રમાણે મહિનાનો <strong>FIFO Color Bar</strong> આપોઆપ લાગશે.</li>
              <li><strong>Sticker Copies:</strong> જેટલા roll/box પર સ્ટીકર ચોંટાડવા હોય તે સંખ્યા લખો (દા.ત. <code>10</code>) અને <strong>Save Inward Lot</strong> દબાવો.</li>
            </ol>
            <div class="ug-ok">✅ આમ કરતાં જ <code>/1</code> થી <code>/10</code> (અને loose <code>/11</code>) pieces આપોઆપ બની જાય છે!</div>
          </div>
          <h3>📅 માસિક FIFO Color Code (જૂનો/નવો માલ તરત ઓળખવા):</h3>
          <div class="ug-colors">
            <span style="background:#eab308; color:#422006">Jan Yellow</span>
            <span style="background:#22c55e; color:#052e16">Feb Green</span>
            <span style="background:#3b82f6; color:#fff">Mar Blue</span>
            <span style="background:#f97316; color:#fff">Apr Orange</span>
            <span style="background:#a855f7; color:#fff">May Purple</span>
            <span style="background:#14b8a6; color:#fff">Jun Teal</span>
            <span style="background:#ec4899; color:#fff">Jul Pink</span>
            <span style="background:#06b6d4; color:#fff">Aug Cyan</span>
            <span style="background:#84cc16; color:#1a2e05">Sep Lime</span>
            <span style="background:#ef4444; color:#fff">Oct Red</span>
            <span style="background:#6366f1; color:#fff">Nov Indigo</span>
            <span style="background:#0f172a; color:#fff">Dec Navy</span>
          </div>
        </section>

        <section id="ug-s3" class="ug-sec">
          <h2>3. Sub-Lot Pieces Tracking (<code>Pcs</code> બટન — <code>/1, /2, /3…</code>)</h2>
          <p>એક જ Lot ના અમુક rolls/boxes જાય અને અમુક બાકી રહે, ત્યારે ગોડાઉનમાં કયો નંબર ગયો અને કયો બાકી તે ભૂલ વગર યાદ રાખવા માટે!</p>
          <div class="ug-demo">
            <strong>📌 Demo ઉદાહરણ (10 Rolls નો Lot):</strong>
            <ul>
              <li>ધારો કે <strong>Roll #1, #2, #7, #8, #9</strong> dispatch થયા → લાલ crossed-out <strong><code>Out: 1-2, 7-9</code></strong> થશે.</li>
              <li><strong>Roll #3, #4, #5, #6, #10</strong> ગોડાઉનમાં બાકી છે → લીલું <strong><code>Left: 3-6, 10 (5/10)</code></strong> તરત દેખાશે!</li>
              <li><strong>નવા સ્ટીકર ન લગાવવા પડે</strong> — અને છતાં કોઈના પણ મોબાઈલ પર કયા નંબર બાકી છે તે સ્પષ્ટ દેખાય!</li>
              <li>જરૂર પડે ત્યારે <code>Pcs</code> ખોલીને <strong><code>🏷️ Queue Remaining (5)</code></strong> દબાવશો તો માત્ર બાકીના <code>/3, /4, /5, /6, /10</code> સ્ટીકર જ print થશે.</li>
              <li><strong>અલગ અલગ વજનવાળા Roll/Cut (જેમ કે Wire / GP Film):</strong> <code>Pcs</code> → <em>Paste Unequal Roll/Cut Weights</em> માં <code>38.6, 40.1, 38, 39.9</code> લખી દો — દરેક roll નું ચોક્કસ વજન/મીટર અલગ બની જશે!</li>
            </ul>
          </div>
        </section>

        <section id="ug-s4" class="ug-sec">
          <h2>4. FIFO Outward / Dispatch (<code>- Outward</code> ટેબ)</h2>
          <p>અહીં બધા lots <strong>સૌથી જૂનો પહેલાં (OLDEST FIRST)</strong> ક્રમમાં ગોઠવાયેલા છે.</p>
          <ol>
            <li>હંમેશાં પીળા <strong><code>OLDEST • FIFO</code></strong> badge વાળો lot પહેલા dispatch કરવો.</li>
            <li><strong><code>Dispatch</code></strong> બટન દબાવો.</li>
            <li>જો તે lot માં <code>Pieces</code> બનેલા હોય, તો ઉપર <strong>🎯 Pick Exact Pieces</strong> દેખાશે — ફક્ત ગયેલા નંબરો પર click કરો (અથવા quick box માં <strong><code>1,2,7-9</code></strong> type કરો).</li>
            <li><strong>Quantity આપોઆપ ભરાઈ જશે!</strong> (અથવા અડધો cut કાપ્યો હોય તો piece tick કર્યા વગર સીધી partial qty લખી શકાય.)</li>
            <li>Party / Challan # / Vehicle # નાખી <strong>Confirm Outward</strong> દબાવો.</li>
            <li><strong>આપોઆપ થતું કામ:</strong> <code>available_qty</code> ઓછી થાય, <code>pack_count</code> update થાય, lot પર <code>OPEN/CUT</code> લાગે, અને Ledger માં <code>[Pieces: 1-2, 7-9]</code> નોંધાય!</li>
          </ol>
          <p class="ug-note">🔒 <strong>FIFO Protection:</strong> જો કોઈ ભૂલથી જૂનો lot પડ્યો હોવા છતાં નવો lot dispatch કરવા જાય, તો એપ તેને <strong>block</strong> કરશે! ખાસ કારણ હોય (જેમ કે customer ને ચોક્કસ cut/width જોઈએ) તો જ <strong><code>Override FIFO</code></strong> tick કરી કારણ લખીને આગળ વધવું. Double-dispatch (એક જ <code>#7</code> બે વાર) પણ block થાય છે.</p>
          <p><strong>4 Outward Types:</strong> <code>OUTWARD</code> (Customer dispatch) • <code>ISSUE</code> (Site/Factory વપરાશ) • <code>SCRAP</code> (ખરાબ/નુકસાન) • <code>ADJUSTMENT</code> (Physical minus).</p>
          <div class="ug-demo">
            <strong>📋 Multi-Item Dispatch Challan (એકસાથે ઘણી Items / Truck Dispatch):</strong>
            <ul>
              <li><code>- Outward</code> પેજ પર <strong><code>📋 + Create Dispatch Challan (Multi-Item)</code></strong> દબાવો.</li>
              <li>Customer, Site, Vehicle #, Driver, LR #, અને <strong><code>+ Add Item / Lot</code></strong> થી જેટલી item જોઈએ તે ઉમેરી, દરેકના exact <code>/1, /2, /3…</code> Boxes/Pieces અને optional <strong>Gross Weight (Kg)</strong> નાખો.</li>
              <li>Confirm કરતાં જ <strong>એકસાથે બધા stock બાદ</strong> થાય અને Auto Challan # (<strong><code>DC-2612-001</code></strong>) સાથે <strong>Dispatch Challans</strong> register માં Date-wise સેવ થાય!</li>
              <li>Sales Invoice બને પછી <strong><code>+ Inv #</code></strong> બટનથી Invoice નંબર લિંક કરી રાખો અને ગમે ત્યારે <strong><code>🖨️ PDF</code></strong> અથવા <strong><code>CSV</code></strong> download કરો.</li>
            </ul>
          </div>
        </section>

        <section id="ug-s5" class="ug-sec">
          <h2>5. ભૂલ સુધારવી — <code>Edit Lot</code> અને <code>Void Lot</code></h2>
          <ul>
            <li><strong>Physical Recount / Packing સુધારવા (<code>Edit</code> બટન):</strong> Outward / Inward / Workflows માં <code>Edit</code> દબાવો → Rack, Pack Size, Loose, Notes, Date, અથવા <strong>Physical Qty</strong> બદલો. જો Qty બદલો તો નીચે <em>Adjustment Reason</em> લખો — Ledger માં આપોઆપ <code>ADJUSTMENT</code> entry પડી જશે!</li>
            <li><strong>ખોટી Entry હટાવવા (<code>Void / Zero Out Lot</code>):</strong> History ધરાવતો lot <em>Delete</em> કરવાથી જૂના મહિનાનો હિસાબ બગડી જાય એટલે Delete block છે. એના બદલે <strong><code>Edit → Void / Zero Out Lot</code></strong> દબાવી કારણ લખો — બાકી stock <code>0</code> થઈ જશે, pieces બંધ થશે, પણ audit history સલામત રહેશે!</li>
          </ul>
        </section>

        <section id="ug-s6" class="ug-sec">
          <h2>6. 5 Workflows (<code>5 Workflows</code> ટેબ) — Zero Double Stock Flow</h2>
          <p class="ug-note">✅ <strong>મહત્વનો નિયમ:</strong> નવો ખરીદેલો માલ <strong>ફક્ત ઉપરના <code>+ Inward</code> ટેબમાંથી જ</strong> દાખલ કરવો (Outward કે 5 Workflows માં અલગ Inward બટન નથી રાખ્યું જેથી ડબલ એન્ટ્રી ક્યારેય ન થાય!).</p>
          <table class="ug-mini">
            <tr><th>Code</th><th>નામ</th><th>ક્યારે વાપરવું (ઉદાહરણ)</th><th>Stages</th></tr>
            <tr><td><strong>TD</strong></td><td>Trading</td><td>સીધો ખરીદ-સ્ટોક-વેચાણ (Nets, GP Film, GI Wire, Bolts, Clips, Clamps)</td><td>Inward → Outward</td></tr>
            <tr><td><strong>MFG</strong></td><td>Manufacturing</td><td>કાચા માલમાંથી ઈન-હાઉસ પ્રોડક્શન</td><td>RM → Machine Work → FG → Dispatched</td></tr>
            <tr><td><strong>JOB</strong></td><td>Jobwork</td><td>બહાર jobworker ને પ્રક્રિયા માટે મોકલવું</td><td>RM → P-1 → P-2 → P-3 → Workshop (P-4) → FG</td></tr>
            <tr><td><strong>FAB</strong></td><td>Fabrication</td><td>GI Pipe / Sheet cutting, bending, welding</td><td>RM (Pipe) → P-1..P-4 → FG → Dispatched</td></tr>
            <tr><td><strong>ASM</strong></td><td>Assembly</td><td>એક કરતાં વધુ RM/TDR parts ભેગા કરી નવો Kit/FG બનાવવો</td><td>RM / Parts → Assembly → FG → Dispatched</td></tr>
          </table>
          <div class="ug-demo">
            <strong>📌 ત્રણ ખાસ બટનનો સ્પષ્ટ તફાવત:</strong>
            <ul>
              <li><strong><code>⇄ Take Stock into Process (WIP)</code> (MFG / JOB / FAB):</strong> ગોડાઉનમાં પડેલા હાલના <code>RM / TDR</code> lot માંથી (FIFO મુજબ!) qty <strong>બાદ</strong> કરીને એ જ qty નો <strong><code>WIP</code> Lot</strong> બનાવે છે — <strong>કુલ stock ડબલ નહીં થાય!</strong></li>
              <li><strong><code>→ Next Stage</code>:</strong> એ જ WIP lot ને આગળના stage (દા.ત. Process-1 → Process-2) પર લઈ જાય છે.</li>
              <li><strong><code>→ Make FG</code>:</strong> કાચા માલ/WIP માંથી <strong>નવો Finished Goods lot (<code>FG READY</code>)</strong> બનાવે છે! <em>Wastage પણ સાચી રીતે બાદ થાય છે</em> — દા.ત. <code>100 Kg</code> માંથી <code>60 Kg</code> વપરાયું + <code>15 Kg</code> wastage = <strong>કુલ <code>75 Kg</code> બાદ, <code>25 Kg</code> બાકી!</strong></li>
              <li><strong><code>🧩 Assemble Multiple RM → New FG Lot</code> (<code>ASM</code>):</strong> એકથી વધુ component lots ભેગા કરી 1 નવો <code>FG READY</code> lot બને છે (એક જ lot બે વાર ઉમેરાય તો total આપોઆપ સરવાળો થઈને check થાય છે).</li>
            </ul>
          </div>
        </section>

        <section id="ug-s7" class="ug-sec">
          <h2>7. A4 6-Sticker Printer (<code>A4 Stickers</code> ટેબ)</h2>
          <ol>
            <li><strong>Sticker પરના સ્પષ્ટ રંગીન Badges &amp; સાફ Lot # (કોઈ duplicate <code>TD-TD</code> નહીં!):</strong>
              <ul>
                <li><span style="background:#e0f2fe; color:#075985; border:1px solid #0284c7; padding:1px 6px; border-radius:4px; font-weight:800;">TDR</span> = <strong>Trading Ready</strong> (Lot #: <code>TD-2612-001</code>) — સીધો વેચાણ/dispatch માટે!</li>
                <li><span style="background:#fef3c7; color:#92400e; border:1px solid #d97706; padding:1px 6px; border-radius:4px; font-weight:800;">RM</span> = <strong>Raw Material</strong> (Lot #: <code>MFG-RM-2612-001</code>) — કાચો માલ!</li>
                <li><span style="background:#f3e8ff; color:#5b21b6; border:1px solid #7c3aed; padding:1px 6px; border-radius:4px; font-weight:800;">WIP</span> = <strong>Work In Progress</strong> (Lot #: <code>FAB-WIP-2612-002</code>) — ચાલુ કામ!</li>
                <li><span style="background:#dcfce7; color:#065f46; border:1px solid #059669; padding:1px 6px; border-radius:4px; font-weight:800;">FG READY</span> = <strong>Finished Goods</strong> (Lot #: <code>ASM-FG-2612-003</code>) — તૈયાર માલ!</li>
              </ul>
            </li>
            <li>કોઈપણ lot ની બાજુમાં <strong>🏷️</strong> દબાવો (અથવા <code>Pcs → Queue Remaining</code> દબાવો).</li>
            <li><strong>Start #</strong> (દા.ત. 1 થી 6 પ્રિન્ટ થઈ ગયા હોય તો આગળના માટે <code>7</code>) અને <strong>Copies</strong> પસંદ કરો.</li>
            <li><strong>અડધી વપરાયેલી A4 sheet ફરી વાપરવા:</strong> <code>Start at A4 Slot #</code> માં Slot <code>2..6</code> પસંદ કરો — ઉપરની ખાલી જગ્યા skip થઈ જશે!</li>
            <li>દરેક સ્ટીકર પર પીળી પટ્ટીમાં <strong><code>📦 1 Roll = 100 Mtr</code></strong> / <strong><code>1 Box = 5000 Nos</code></strong>, <strong>Code-39 Barcode</strong> (<code>LOT/1, /2, /3…</code>), અને <strong><code>☐ QC OK  ☐ OPEN  Rem: ____</code></strong> છપાશે.</li>
            <li><strong>Chrome Print Settings (1 વાર સેટ કરી લો):</strong> Paper Size = <strong><code>A4</code></strong> | Margins = <strong><code>Default</code></strong> | Scale = <strong><code>Default / 100%</code></strong> | Pages per sheet = <code>1</code>. <em>(હવે નીચેની row ક્યારેય નહીં કપાય અને ચારે બાજુ સરખી cutting જગ્યા રહેશે.)</em></li>
            <li><strong>Barcode Scan નોટ:</strong> સાદો 1D Barcode માત્ર Lot/Piece ID (જેમ કે <code>TD-2612-131/6</code>) બતાવે છે જેથી scanner gun ફાસ્ટ કામ કરે. Dispatch પછી જૂના કાગળ પર પેનથી <code>Rem:</code> લખવું અથવા નવું sticker reprint કરવું.</li>
            <li>Save as PDF કરતી વખતે file નું નામ આપોઆપ Lot # અને તારીખ પ્રમાણે set થઈ જશે!</li>
          </ol>
        </section>

        <section id="ug-s8" class="ug-sec">
          <h2>8. Stock Ledger (<code>Ledger</code> ટેબ)</h2>
          <ul>
            <li>દરેક Inward, Outward, Physical Edit (<code>ADJUSTMENT</code>), Void, અને Process move ની પાક્કી હિસ્ટ્રી Lot-wise <strong>Running Balance</strong> સાથે અહીં રહે છે.</li>
            <li><strong>Date બટન</strong> દબાવી <em>Newest ↔ Oldest</em> ક્રમ બદલી શકાય.</li>
            <li>Item / Workflow / Type પ્રમાણે filter કરીને <strong><code>Download CSV</code></strong> કરો (Excel formula-injection થી સુરક્ષિત).</li>
          </ul>
        </section>

        <section id="ug-s9" class="ug-sec">
          <h2>9. Monthly Stock &amp; Physical Verification (<code>Monthly</code> ટેબ)</h2>
          <p>ફોર્મ્યુલા: <strong>Opening (ગયા મહિનાનું Closing) + Inward (+) − Outward (−) = Book Closing</strong>.</p>
          <ol>
            <li>ઉપરથી <strong>મહિનો</strong> (દા.ત. <code>Dec 2026</code>) અને જોઈએ તો <strong>Category / Workflow</strong> filter પસંદ કરો.</li>
            <li>દરેક item ની સામે <strong>Physical</strong> ખાનામાં ગોડાઉનમાં ગણેલો સાચો આંકડો લખો — તે <strong>આપોઆપ કાયમી સેવ (<code>• Saved ✓</code>)</strong> થઈ જશે!</li>
            <li><strong>Variance:</strong> <code>0</code> હોય તો <strong>લીલું</strong>, તફાવત હોય તો <strong>લાલ</strong> (<code>+</code> વધારે / <code>-</code> ઓછો).</li>
            <li><strong><code>🖨️ Print A4 Sheet</code></strong> થી Store Keeper &amp; Authorized Signatory ની સહી વાળી sheet print કરો, અથવા <strong><code>Download CSV</code></strong> લો.</li>
          </ol>
        </section>

        <section id="ug-s10" class="ug-sec">
          <h2>10. LAN Security PIN, Validation &amp; Backup / Restore (<code>Settings</code> ટેબ)</h2>
          <ul>
            <li><strong>Phone &amp; Email Check:</strong> 10-digit mobile (અથવા <code>0</code> / <code>91</code> prefix) અને સાચો email format ફરજિયાત check થાય છે — ખોટો નંબર/email save નહીં થાય.</li>
            <li><strong>LAN PIN Lock (PC Wi-Fi Server માટે):</strong> Settings માં 4+ અક્ષરનો PIN રાખી દો જેથી Wi-Fi પરનું કોઈ અજાણ્યું મોબાઈલ stock બદલી/delete ન કરી શકે.</li>
            <li><strong>રોજિંદો Backup નિયમ:</strong> દિવસ પૂરો થાય એટલે <strong><code>Download Full Backup (JSON)</code></strong> દબાવી ફાઈલ Google Drive / WhatsApp / Pen Drive માં રાખવી. (એમાં Items, Lots, Pieces, Movements, Process Logs અને Monthly Physical Counts બધું હોય છે!)</li>
            <li><strong><code>Clear All Data</code> &amp; <code>Load Initial Physical Stock</code>:</strong> <code>Clear All Data</code> કરવા માટે <strong><code>DELETE</code></strong> લખીને confirm કરવું પડે છે — Backup વગર પછી કરેલા ફેરફારો recover નથી થતા! <code>Load Initial Physical Stock</code> ફક્ત મૂળ 10-sheet snapshot જ reload કરે છે.</li>
          </ul>
        </section>

        <section id="ug-s11" class="ug-sec">
          <h2>11. નવા કર્મચારીઓ માટે Quick Checklist (ભૂલોથી બચો ✅❌)</h2>
          <div class="ug-dos">
            <div>
              <strong>✅ હંમેશાં કરવું (DO's)</strong>
              <ul>
                <li>નવો માલ આવે એટલે હંમેશાં <strong>નવો Lot</strong> બનાવવો.</li>
                <li>હંમેશાં <strong><code>Pack Type + Qty per Pack</code></strong> ભરવું (sticker સ્પષ્ટ બને).</li>
                <li>Dispatch કરતી વખતે <strong>પીળો <code>OLDEST • FIFO</code> lot</strong> અને exact <strong><code>piece_nos</code></strong> tick કરવા.</li>
                <li>Physical ફેરફાર હોય તો સીધો <strong><code>Edit → Reason</code></strong> સાથે કરવો.</li>
                <li>અઠવાડિયામાં/રોજ <strong>JSON Backup</strong> download કરી રાખવો.</li>
              </ul>
            </div>
            <div>
              <strong>❌ ક્યારેય ન કરવું (DON'Ts)</strong>
              <ul>
                <li>જૂના lot માં નવો માલ ભેગો (Edit થી) <strong>ન ઉમેરવો</strong>.</li>
                <li>કારણ વગર <code>Override FIFO</code> ન વાપરવું.</li>
                <li>ખોટી entry માટે બેકડેટ ગૂંચવાડો ન કરવો — <strong><code>Void Lot</code></strong> વાપરવો.</li>
                <li><strong>Backup લીધા વગર</strong> <code>Clear All Data</code> બટન ક્યારેય ન દબાવવું!</li>
                <li>એક જ પેપર પર sticker બદલાયા વગર નવી qty માની ન લેવી — હંમેશાં app માં <code>Left:</code> check કરવું.</li>
              </ul>
            </div>
          </div>
        </section>

        <div class="ug-footer">
          <strong>Umapati Greenequip India LLP</strong> — Stock, FIFO Lot, Sub-Lot Pieces &amp; A4 Sticker ERP • Gujarati SOP v1.0
        </div>
      </div>
    `;
  }

  window.openHelpGuideModal = function () {
    if (typeof window.openModal !== 'function') return;
    window.openModal(`
      <div class="modal-head no-print" style="position:sticky; top:-18px; background:#fff; padding:12px 0 10px; margin-top:-6px; border-bottom:1px solid #dbe3ec; z-index:5;">
        <div>
          <h3 style="margin:0;">📖 સંપૂર્ણ ગુજરાતી User Guide &amp; Demo</h3>
          <div class="muted" style="font-size:12px;">1 થી છેલ્લા સ્ટેપ સુધી • બધા મોડ્યુલ &amp; ઉદાહરણો સાથે</div>
        </div>
        <div class="btn-row">
          <button class="btn btn-success btn-sm" onclick="printHelpGuidePdf()">🖨️ Print / Save PDF</button>
          <button class="btn btn-secondary btn-sm" onclick="closeModal()">✕</button>
        </div>
      </div>
      ${guideBodyHtml()}
    `);
    const card = document.getElementById('modal-card');
    if (card) card.classList.add('ug-modal-wide');
  };

  window.printHelpGuidePdf = function () {
    const area = document.getElementById('print-area');
    if (!area) return;
    area.innerHTML = `<div class="ug-print-wrap">${guideBodyHtml()}</div>`;
    if (typeof window.printWithTitle === 'function') {
      window.printWithTitle('Umapati_ERP_Gujarati_User_Guide');
    } else {
      window.print();
    }
  };
})();
