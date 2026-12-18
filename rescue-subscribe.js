/* Deep Cuts EDH — lightweight, consent-based follow.it signup on the homepage.
   This is a public publisher-provided form endpoint, not a site secret. */
(() => {
  'use strict';
  const reports = document.querySelector('.hub-reports');
  if (!reports || document.querySelector('.dc-subscribe')) return;
  const section = document.createElement('section');
  section.className = 'dc-subscribe';
  section.setAttribute('aria-labelledby', 'dcSubscribeHeading');
  section.innerHTML = `<div class="wrap dc-subscribe-grid">
    <div class="dc-subscribe-copy">
      <h2 class="dc-subscribe-heading" id="dcSubscribeHeading">Get each new rescue by email</h2>
      <p>We email you when a new rescue goes up. Free, no account needed.</p>
    </div>
    <div class="dc-follow-box">
      <form class="dc-follow-form" method="post" action="https://api.follow.it/subscription-form/ZGY5eUdvK3BUVXRMdWdaMys5NVRWcUg4L3QrQkZTcUY3RlBDVWQ3SkJ4cmNVblgzMUVUNWVIaHZlUkRsaUdCUGlsWkcxQTlPMCtzUVVubTZTRkE3M2loNk9JRTRTM254MWtEaWRvVEEyUU9jd2JtQndTbEhybGQ3eFdDbzk1YkZ8K0hwc1F1K1AveXlvNGlhbzl0OVB1VHA0dk5UQ1A5YlFtT1pHSUdOY2t2az0=/8">
        <label for="dcFollowEmail">Email address</label>
        <div class="dc-follow-fields">
          <input id="dcFollowEmail" type="email" name="email" autocomplete="email" placeholder="Your email address" required>
          <button type="submit">Subscribe</button>
        </div>
      </form>
      <p class="dc-follow-fine">Email delivery is provided by follow.it. Deep Cuts EDH may see the email you submit. Unsubscribe anytime. <a href="/privacy">Privacy details</a></p>
      <p class="dc-follow-direct"><a href="https://follow.it/deep-cuts-edh-commander-rescue-reports?leanpub" target="_blank" rel="noopener noreferrer">Or subscribe on follow.it ↗</a></p>
      <a class="dc-follow-powered" href="https://follow.it/" target="_blank" rel="noopener noreferrer">Powered by <img src="https://follow.it/images/colored-logo.svg" alt="follow.it" width="67" height="16" loading="lazy"></a>
    </div>
  </div>`;
  reports.insertAdjacentElement('afterend', section);
})();
