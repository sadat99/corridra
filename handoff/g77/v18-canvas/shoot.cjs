const { chromium } = require(process.argv[2]);
(async () => {
  const out = process.argv[3];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto('http://127.0.0.1:8791/Home_V18_Account.dc.html', { waitUntil: 'networkidle' }).catch(()=>{});
  await page.waitForTimeout(1500);
  const names = {1:'home',2:'mywork-requests',3:'request-room-details',4:'new-request',5:'companies',6:'delegations-hub',7:'organiser-room-applicants',8:'participant-room',9:'my-businesses',10:'plan-invoices',11:'more',12:'phone-320',13:'organise-step1',14:'participate-join',15:'request-assistance',16:'organise-step2',17:'organise-step3',18:'organise-step4-publish',19:'organise-live',20:'organiser-room-empty',21:'managed-proposal',22:'mywork-meetings',23:'mywork-results',24:'company-detail',25:'request-room-meetings'};
  for (let i = 1; i <= 25; i++) {
    await page.evaluate((i) => { const r = document.getElementById('r' + i); if (r) { r.checked = true; r.dispatchEvent(new Event('change', {bubbles:true})); } }, i);
    await page.waitForTimeout(150);
    // scroll main to top and capture full main height
    const h = await page.evaluate(() => { const m = document.querySelector('.main'); if (!m) return 900; m.scrollTop = 0; return m.scrollHeight; });
    await page.screenshot({ path: `${out}/${String(i).padStart(2,'0')}-${names[i]}.png` });
    if (h > 800) {
      await page.evaluate(() => { const m = document.querySelector('.main'); m.scrollTop = m.scrollHeight; });
      await page.waitForTimeout(100);
      await page.screenshot({ path: `${out}/${String(i).padStart(2,'0')}-${names[i]}-bottom.png` });
    }
  }
  await browser.close();
})();
