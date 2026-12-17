import { chromium } from 'playwright';

const baseUrl =
  process.env.BASE_URL || 'https://fgn-nn.ru';

const routes = [
  ['/', '8', 'B24_FORM_8_END'],
  ['/start.html', '16', 'B24_FORM_16_END'],
  ['/kapsulirovanie/', '10', 'B24_FORM_10_END'],
  ['/fasovka-sypuchih-produktov/', '16', 'B24_FORM_16_END'],
  ['/fasovka-chaya-i-sborov/', '16', 'B24_FORM_16_END'],
  ['/upakovka-i-markirovka-bad/', '16', 'B24_FORM_16_END'],
  ['/kontraktnoe-proizvodstvo-bad/', '16', 'B24_FORM_16_END']
];

const widths = [390, 1366];
const failures = [];
const fail = (message) => failures.push(message);

const browser = await chromium.launch({ headless: true });

try {
  for (const width of widths) {
    for (const [route, id, expectedGoal] of routes) {
      const page = await browser.newPage({
        viewport: {
          width,
          height: width < 500 ? 844 : 900
        }
      });

      await page.addInitScript(() => {
        try {
          localStorage.setItem('fgn_analytics_consent', JSON.stringify({
            status: 'granted',
            decidedAt: Date.now(),
            expiresAt: Date.now() + 60 * 60 * 1000
          }));
        } catch {}

        window.__fgnGoalCalls = [];
        window.ym = (...args) => window.__fgnGoalCalls.push(args);
      });

      const runtimeErrors = [];
      const resources = [];
      await page.route('**/*', (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() !== 'GET' || /(^|\.)(yandex\.(ru|com)|workers\.dev)$/.test(url.hostname)) {
          return route.abort();
        }
        return route.continue();
      });
      const recordResource = (request, status) => {
        const url = new URL(request.url());
        if (url.pathname.startsWith('/forms/') || url.hostname.endsWith('.bitrix24.ru')) {
          resources.push(`${url.hostname}/${url.pathname.split('/').pop()} ${status}`);
        }
      };
      page.on('response', (response) => recordResource(response.request(), response.status()));
      page.on('requestfailed', (request) => recordResource(request, request.failure()?.errorText));

      page.on('pageerror', (error) => {
        runtimeErrors.push(`PAGEERROR: ${error.message}`);
      });

      page.on('console', (message) => {
        const text = message.text();

        if (
          message.type() === 'error' &&
          /content security policy|violates the following|refused to (?:frame|load|connect|execute)/i.test(text)
        ) {
          runtimeErrors.push(`CSP: ${text}`);
        }
      });

      try {
        const response = await page.goto(
          baseUrl + route,
          {
            waitUntil: 'domcontentloaded',
            timeout: 30000
          }
        );

        if (!response?.ok()) {
          fail(
            `${route} @ ${width}px: HTTP ` +
            `${response?.status() || 'без ответа'}`
          );
        }

        const host = page.locator(
          `iframe[data-bitrix-form-frame="${id}"]`
        ).first();

        await host.waitFor({
          state: 'visible',
          timeout: 20000
        });

        const frame = host.contentFrame();
        const wrapper = frame
          .locator('.b24-form-wrapper')
          .first();

        await wrapper.locator('input:not([type="hidden"]):visible').first().waitFor({
          state: 'visible',
          timeout: 24000
        });
        await wrapper.locator('button:visible').first().waitFor({ timeout: 4000 });
        // Wait for the final font layout and the asynchronous parent resize message.
        await wrapper.evaluate((element) => element.ownerDocument.fonts.ready.then(() => true));
        await page.waitForFunction((formId) => {
          const host = document.querySelector(`iframe[data-bitrix-form-frame="${formId}"]`);
          const form = host?.contentDocument?.querySelector('.b24-form-wrapper');
          return form && Math.abs(host.getBoundingClientRect().height - form.getBoundingClientRect().height) <= 2;
        }, id, { timeout: 4000 });

        const wrappers = await frame
          .locator('.b24-form-wrapper')
          .count();

        const nodes = await frame
          .locator('[class*="b24"]')
          .count();

        const frameSize = await host.evaluate((element) => ({
          width: Math.round(
            element.getBoundingClientRect().width
          ),
          height: Math.round(
            element.getBoundingClientRect().height
          )
        }));

        const formHeight = Math.ceil(
          await wrapper.evaluate(
            (element) =>
              element.getBoundingClientRect().height
          )
        );

        const difference =
          frameSize.height - formHeight;

        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            window.innerWidth
        );

        if (wrappers !== 1) {
          fail(
            `${route} @ ${width}px: wrappers=${wrappers}`
          );
        }

        if (nodes < 1) {
          fail(
            `${route} @ ${width}px: Bitrix UI отсутствует`
          );
        }

        if (
          frameSize.width < 240 ||
          frameSize.height < 100
        ) {
          fail(
            `${route} @ ${width}px: iframe ` +
            `${frameSize.width}×${frameSize.height}`
          );
        }

        if (Math.abs(difference) > 2) {
          fail(
            `${route} @ ${width}px: лишняя высота iframe ` +
            `${difference}px`
          );
        }

        if (overflow > 1) {
          fail(
            `${route} @ ${width}px: overflow=${overflow}px`
          );
        }

        await wrapper.evaluate((element, formId) => {
          element.ownerDocument.defaultView.dispatchEvent(new CustomEvent(
            'b24:form:send:success',
            {
              detail: {
                object: {
                  identification: {
                    id: Number(formId)
                  }
                },
                data: { resultId: 'smoke-test' }
              }
            }
          ));
        }, id);

        try {
          await page.waitForFunction(
            (goal) =>
              window.__fgnGoalCalls?.some((args) =>
                args[0] === 111744945 &&
                args[1] === 'reachGoal' &&
                args[2] === goal
              ),
            expectedGoal,
            { timeout: 3000 }
          );
        } catch {
          fail(
            `${route} @ ${width}px: форма №${id} ` +
            `не передала цель ${expectedGoal}`
          );
        }

        const goals = await page.evaluate(() => window.__fgnGoalCalls
          .filter((args) => args[0] === 111744945 && args[1] === 'reachGoal')
          .map((args) => args[2]));
        for (const goal of ['request_submit', expectedGoal]) {
          if (goals.filter((name) => name === goal).length !== 1) {
            fail(`${route} @ ${width}px: ожидается ровно один вызов цели ${goal}`);
          }
        }

        for (const error of new Set(runtimeErrors)) {
          fail(`${route} @ ${width}px: ${error}`);
        }

        console.log(
          `OK ${route} form=${id} width=${width} ` +
          `iframe=${frameSize.width}x${frameSize.height} ` +
          `nodes=${nodes}`
        );
      } catch (error) {
        fail(
          `${route} @ ${width}px: ` +
          `${error.message} | ресурсы: ${resources.join(', ')} | ${runtimeErrors.join(' | ')}`
        );
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(
    `Production Bitrix smoke failed: ${failures.length}`
  );

  failures.forEach((failure) =>
    console.error(`- ${failure}`)
  );

  process.exit(1);
}

console.log(
  `Production Bitrix smoke passed: ` +
  `${routes.length} routes × ${widths.length} widths.`
);
