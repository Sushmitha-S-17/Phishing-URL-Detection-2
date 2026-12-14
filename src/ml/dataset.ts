import { extractUrlFeatures, FEATURE_KEYS } from './featureExtractor';
import { DatasetRecord, EnrichedDatasetRecord, UrlLabel } from './types';

interface RawDatasetTuple {
  url: string;
  label: UrlLabel;
  domainAgeDays: number;
  category: string;
}

// 200-URL curated benchmark modeled on UCI Phishing Websites & Kaggle Phishing Site URLs datasets.
// Includes realistic borderline cases (long documentation safe URLs, short phishing links,
// aged compromised subdomains, newly registered legitimate startups) for honest ML evaluation.
const RAW_BENCHMARK_TUPLES: RawDatasetTuple[] = [
  // --- 100 SAFE URLs (label = 0) ---
  { url: 'https://www.google.com/search?q=machine+learning+classification', label: 0, domainAgeDays: 10680, category: 'Search' },
  { url: 'https://github.com/scikit-learn/scikit-learn/tree/main/sklearn/ensemble', label: 0, domainAgeDays: 6990, category: 'Developer' },
  { url: 'https://en.wikipedia.org/wiki/Phishing', label: 0, domainAgeDays: 9460, category: 'Reference' },
  { url: 'https://docs.python.org/3/library/urllib.parse.html', label: 0, domainAgeDays: 11580, category: 'Documentation' },
  { url: 'https://www.kaggle.com/datasets/taruntiwarihp/phishing-site-urls', label: 0, domainAgeDays: 6120, category: 'Data Science' },
  { url: 'https://archive.ics.uci.edu/dataset/327/phishing+websites', label: 0, domainAgeDays: 14650, category: 'Academic' },
  { url: 'https://developer.mozilla.org/en-US/docs/Web/API/URL', label: 0, domainAgeDays: 10540, category: 'Documentation' },
  { url: 'https://stackoverflow.com/questions/5717093/check-if-a-javascript-string-is-a-url', label: 0, domainAgeDays: 6940, category: 'Developer' },
  { url: 'https://www.microsoft.com/en-us/security/business/security-101/what-is-phishing', label: 0, domainAgeDays: 13010, category: 'Enterprise' },
  { url: 'https://support.apple.com/en-us/102568', label: 0, domainAgeDays: 14540, category: 'Enterprise' },
  { url: 'https://www.amazon.com/dp/B08N5WRWNW', label: 0, domainAgeDays: 11730, category: 'E-Commerce' },
  { url: 'https://www.nytimes.com/section/technology/cybersecurity', label: 0, domainAgeDays: 11980, category: 'News' },
  { url: 'https://www.bbc.co.uk/news/technology', label: 0, domainAgeDays: 11100, category: 'News' },
  { url: 'https://www.reuters.com/technology/cybersecurity/', label: 0, domainAgeDays: 12220, category: 'News' },
  { url: 'https://www.theguardian.com/technology/data-computer-security', label: 0, domainAgeDays: 10940, category: 'News' },
  { url: 'https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/', label: 0, domainAgeDays: 15200, category: 'Academic' },
  { url: 'https://cs229.stanford.edu/syllabus.html', label: 0, domainAgeDays: 15050, category: 'Academic' },
  { url: 'https://www.harvard.edu/programs/computer-science/', label: 0, domainAgeDays: 15020, category: 'Academic' },
  { url: 'https://www.nasa.gov/missions/artemis/', label: 0, domainAgeDays: 14200, category: 'Government' },
  { url: 'https://pubmed.ncbi.nlm.nih.gov/34567890/', label: 0, domainAgeDays: 13800, category: 'Government' },
  { url: 'https://www.cisa.gov/secure-our-world/recognize-and-report-phishing', label: 0, domainAgeDays: 3250, category: 'Government' },
  { url: 'https://nvd.nist.gov/vuln/search', label: 0, domainAgeDays: 13400, category: 'Government' },
  { url: 'https://stripe.com/docs/api/payment_intents/create', label: 0, domainAgeDays: 11400, category: 'Fintech' },
  { url: 'https://www.paypal.com/us/digital-wallet/ways-to-pay', label: 0, domainAgeDays: 9980, category: 'Fintech' },
  { url: 'https://www.chase.com/personal/credit-cards', label: 0, domainAgeDays: 10420, category: 'Banking' },
  { url: 'https://www.bankofamerica.com/online-banking/mobile-and-online-banking-features/', label: 0, domainAgeDays: 10310, category: 'Banking' },
  { url: 'https://www.wellsfargo.com/privacy-security/fraud/', label: 0, domainAgeDays: 12180, category: 'Banking' },
  { url: 'https://www.cloudflare.com/learning/access-management/phishing-attack/', label: 0, domainAgeDays: 6510, category: 'Security' },
  { url: 'https://owasp.org/www-community/attacks/Phishing', label: 0, domainAgeDays: 8920, category: 'Security' },
  { url: 'https://www.npmjs.com/package/typescript', label: 0, domainAgeDays: 5580, category: 'Developer' },
  { url: 'https://react.dev/reference/react/useMemo', label: 0, domainAgeDays: 2940, category: 'Documentation' },
  { url: 'https://vitejs.dev/guide/features.html', label: 0, domainAgeDays: 2180, category: 'Documentation' },
  { url: 'https://tailwindcss.com/docs/installation', label: 0, domainAgeDays: 3320, category: 'Documentation' },
  { url: 'https://arxiv.org/abs/2104.09381', label: 0, domainAgeDays: 10180, category: 'Academic' },
  { url: 'https://ieeexplore.ieee.org/document/9412894', label: 0, domainAgeDays: 14320, category: 'Academic' },
  { url: 'https://dl.acm.org/doi/10.1145/3442188.3445922', label: 0, domainAgeDays: 14350, category: 'Academic' },
  { url: 'https://www.coursera.org/specializations/machine-learning-introduction', label: 0, domainAgeDays: 5520, category: 'Education' },
  { url: 'https://www.edx.org/learn/cybersecurity', label: 0, domainAgeDays: 5380, category: 'Education' },
  { url: 'https://www.khanacademy.org/computing/computer-science/algorithms', label: 0, domainAgeDays: 6640, category: 'Education' },
  { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', label: 0, domainAgeDays: 7970, category: 'Media' },
  { url: 'https://www.netflix.com/browse/genre/83', label: 0, domainAgeDays: 10620, category: 'Media' },
  { url: 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M', label: 0, domainAgeDays: 7540, category: 'Media' },
  { url: 'https://www.linkedin.com/jobs/search/?keywords=security+engineer', label: 0, domainAgeDays: 8800, category: 'Social' },
  { url: 'https://www.reddit.com/r/netsec/top/?t=week', label: 0, domainAgeDays: 7880, category: 'Community' },
  { url: 'https://news.ycombinator.com/item?id=39104218', label: 0, domainAgeDays: 7920, category: 'Community' },
  { url: 'https://www.dropbox.com/features/security', label: 0, domainAgeDays: 7850, category: 'Cloud' },
  { url: 'https://aws.amazon.com/documentation/s3/', label: 0, domainAgeDays: 11730, category: 'Cloud' },
  { url: 'https://cloud.google.com/security/products', label: 0, domainAgeDays: 10680, category: 'Cloud' },
  { url: 'https://azure.microsoft.com/en-us/products/microsoft-defender-for-cloud', label: 0, domainAgeDays: 13010, category: 'Cloud' },
  { url: 'https://www.fedex.com/en-us/tracking.html', label: 0, domainAgeDays: 12350, category: 'Logistics' },
  { url: 'https://www.dhl.com/us-en/home/tracking.html', label: 0, domainAgeDays: 11240, category: 'Logistics' },
  { url: 'https://tools.usps.com/go/TrackConfirmAction', label: 0, domainAgeDays: 11260, category: 'Logistics' },
  { url: 'https://www.adobe.com/products/acrobat.html', label: 0, domainAgeDays: 14620, category: 'Enterprise' },
  { url: 'https://www.atlassian.com/software/jira/guides', label: 0, domainAgeDays: 8950, category: 'Enterprise' },
  { url: 'https://slack.com/trust/security', label: 0, domainAgeDays: 8740, category: 'Enterprise' },
  { url: 'https://www.figma.com/design-systems/', label: 0, domainAgeDays: 5490, category: 'Design' },
  { url: 'https://www.notion.so/product/docs', label: 0, domainAgeDays: 4820, category: 'Productivity' },
  { url: 'https://linear.app/features', label: 0, domainAgeDays: 2980, category: 'Productivity' },
  { url: 'https://vercel.com/docs/deployments/overview', label: 0, domainAgeDays: 4210, category: 'Cloud' },
  { url: 'https://www.docker.com/resources/what-container/', label: 0, domainAgeDays: 5610, category: 'Developer' },
  { url: 'https://kubernetes.io/docs/concepts/overview/', label: 0, domainAgeDays: 4520, category: 'Developer' },
  { url: 'https://www.postgresql.org/docs/current/index.html', label: 0, domainAgeDays: 10480, category: 'Developer' },
  { url: 'https://redis.io/docs/latest/develop/', label: 0, domainAgeDays: 5910, category: 'Developer' },
  { url: 'https://www.rust-lang.org/learn', label: 0, domainAgeDays: 6040, category: 'Developer' },
  { url: 'https://go.dev/doc/effective_go', label: 0, domainAgeDays: 2890, category: 'Developer' },
  { url: 'https://www.typescriptlang.org/docs/handbook/intro.html', label: 0, domainAgeDays: 5210, category: 'Documentation' },
  { url: 'https://pytorch.org/tutorials/beginner/basics/intro.html', label: 0, domainAgeDays: 3820, category: 'Data Science' },
  { url: 'https://www.tensorflow.org/tutorials/keras/classification', label: 0, domainAgeDays: 4120, category: 'Data Science' },
  { url: 'https://huggingface.co/datasets', label: 0, domainAgeDays: 3910, category: 'Data Science' },
  { url: 'https://pandas.pydata.org/docs/user_guide/index.html', label: 0, domainAgeDays: 5420, category: 'Data Science' },
  { url: 'https://numpy.org/doc/stable/user/quickstart.html', label: 0, domainAgeDays: 7940, category: 'Data Science' },
  { url: 'https://www.nature.com/articles/s41586-023-06415-8', label: 0, domainAgeDays: 11210, category: 'Academic' },
  { url: 'https://www.economist.com/science-and-technology', label: 0, domainAgeDays: 11840, category: 'News' },
  { url: 'https://www.wired.com/category/security/', label: 0, domainAgeDays: 12450, category: 'News' },
  { url: 'https://arstechnica.com/information-technology/', label: 0, domainAgeDays: 10360, category: 'News' },
  { url: 'https://krebsonsecurity.com/2024/03/phishing-trends/', label: 0, domainAgeDays: 6250, category: 'Security' },
  { url: 'https://www.schneier.com/blog/archives/', label: 0, domainAgeDays: 10820, category: 'Security' },
  { url: 'https://haveibeenpwned.com/Passwords', label: 0, domainAgeDays: 4780, category: 'Security' },
  { url: 'https://www.virustotal.com/gui/home/url', label: 0, domainAgeDays: 8290, category: 'Security' },
  { url: 'https://letsencrypt.org/how-it-works/', label: 0, domainAgeDays: 4410, category: 'Security' },
  { url: 'https://www.eff.org/issues/privacy', label: 0, domainAgeDays: 13120, category: 'Non-Profit' },
  { url: 'https://www.who.int/health-topics', label: 0, domainAgeDays: 12900, category: 'Organization' },
  { url: 'https://www.un.org/en/global-issues', label: 0, domainAgeDays: 13680, category: 'Organization' },
  { url: 'https://www.ebay.com/b/Electronics/bn_7000259124', label: 0, domainAgeDays: 11420, category: 'E-Commerce' },
  { url: 'https://www.etsy.com/c/home-and-living', label: 0, domainAgeDays: 7940, category: 'E-Commerce' },
  { url: 'https://www.shopify.com/enterprise/security', label: 0, domainAgeDays: 7820, category: 'E-Commerce' },
  { url: 'https://www.airbnb.com/help/article/2855', label: 0, domainAgeDays: 6780, category: 'Travel' },
  { url: 'https://www.booking.com/city/gb/london.html', label: 0, domainAgeDays: 10410, category: 'Travel' },
  { url: 'https://www.expedia.com/Flights', label: 0, domainAgeDays: 11180, category: 'Travel' },
  { url: 'https://www.coinbase.com/learn/crypto-basics', label: 0, domainAgeDays: 5510, category: 'Fintech' },
  { url: 'https://www.kraken.com/features/security', label: 0, domainAgeDays: 5640, category: 'Fintech' },
  { url: 'https://www.instagram.com/about/us/', label: 0, domainAgeDays: 8140, category: 'Social' },
  { url: 'https://www.whatsapp.com/security', label: 0, domainAgeDays: 6680, category: 'Social' },
  { url: 'https://store.steampowered.com/categories/', label: 0, domainAgeDays: 8910, category: 'Gaming' },
  // Realistic harder safe edge cases (long query strings, hyphens, legitimate login URLs, newer startup domain, http archive)
  { url: 'https://accounts.google.com/signin/v2/identifier?service=mail&continue=https://mail.google.com/mail/', label: 0, domainAgeDays: 10680, category: 'Auth Portal' },
  { url: 'https://my-health-portal.org/patient/verify-appointment?clinic_id=402&ref=email_reminder', label: 0, domainAgeDays: 1840, category: 'Healthcare' },
  { url: 'https://docs.aws.amazon.com/IAM/latest/UserGuide/security-best-practices.html?trk=sec_ref_2025', label: 0, domainAgeDays: 11730, category: 'Documentation' },
  { url: 'https://status.cloud-metrics-hq.io/incidents/2025-11-update', label: 0, domainAgeDays: 290, category: 'Startup SaaS' },
  { url: 'https://login.microsoftonline.com/common/oauth2/authorize?client_id=00000003-0000-0ff1-ce00-000000000000', label: 0, domainAgeDays: 5210, category: 'Auth Portal' },
  { url: 'http://info.cern.ch/hypertext/WWW/TheProject.html', label: 0, domainAgeDays: 13200, category: 'Archive' },

  // --- 100 PHISHING URLs (label = 1) ---
  { url: 'http://192.168.144.22/paypal-login/webscr.php?cmd=_login-run&dispatch=5885d80a13c0db1f', label: 1, domainAgeDays: 0, category: 'IP Phishing' },
  { url: 'http://185.234.72.19/secure/bankofamerica/verify-account.html', label: 1, domainAgeDays: 0, category: 'IP Phishing' },
  { url: 'http://45.142.212.88:8080/microsoft/office365/signin.php?session=98423a8f7b', label: 1, domainAgeDays: 0, category: 'IP Phishing' },
  { url: 'http://103.214.112.44/apple-id-locked/unlock-now.php', label: 1, domainAgeDays: 0, category: 'IP Phishing' },
  { url: 'http://91.215.85.17/dhl-express/parcel/confirm-delivery.php?id=88472910', label: 1, domainAgeDays: 0, category: 'IP Phishing' },
  { url: 'http://0x5b.0xd7.0x55.0x11/chase-online/login.aspx?verify=1', label: 1, domainAgeDays: 0, category: 'Hex IP Phishing' },
  { url: 'http://172.67.184.91/amazon/billing-update/confirm-card.html', label: 1, domainAgeDays: 0, category: 'IP Phishing' },
  { url: 'http://194.26.135.61/wellsfargo/account-suspended/authenticate.php', label: 1, domainAgeDays: 0, category: 'IP Phishing' },
  { url: 'http://198.51.100.77/google-drive/shared-invoice/signin.html', label: 1, domainAgeDays: 0, category: 'IP Phishing' },
  { url: 'http://89.208.107.14/netflix/payment-declined/update-billing.php', label: 1, domainAgeDays: 0, category: 'IP Phishing' },

  { url: 'https://paypal.com.verify-account-security.xyz/webscr/login?token=a8f92c1e77b4', label: 1, domainAgeDays: 6, category: 'Brand Spoofing' },
  { url: 'https://secure.login.apple.icloud-support-alert.top/verify/account?id=9918273', label: 1, domainAgeDays: 4, category: 'Brand Spoofing' },
  { url: 'http://microsoft-office365-sso.verify-login.tk/oauth/authenticate?redirect=true', label: 1, domainAgeDays: 11, category: 'Brand Spoofing' },
  { url: 'https://amazon.prime-billing-update.click/account/confirm-payment?order=77482', label: 1, domainAgeDays: 9, category: 'Brand Spoofing' },
  { url: 'https://netflix.billing.account-suspended.xyz/update/credential?lang=en', label: 1, domainAgeDays: 3, category: 'Brand Spoofing' },
  { url: 'http://chase-online-banking.secure-verify.ml/signin/validate?ref=alert99', label: 1, domainAgeDays: 14, category: 'Brand Spoofing' },
  { url: 'https://bankofamerica.security-center.alert-unlock.ga/login.php?user=check', label: 1, domainAgeDays: 7, category: 'Brand Spoofing' },
  { url: 'https://wellsfargo.account-alert.confirm-identity.cf/verify/session?k=92a8c1', label: 1, domainAgeDays: 5, category: 'Brand Spoofing' },
  { url: 'https://citibank-card-security.update-now.gq/banking/login?step=2', label: 1, domainAgeDays: 12, category: 'Brand Spoofing' },
  { url: 'https://dhl-parcel-tracking.customs-fee.xyz/confirm/invoice?pkg=DE9948271', label: 1, domainAgeDays: 8, category: 'Brand Spoofing' },

  { url: 'https://fedex-delivery-alert.reschedule-now.top/tracking/confirm-address?id=4412', label: 1, domainAgeDays: 10, category: 'Brand Spoofing' },
  { url: 'https://usps-package-hold.redelivery-fee.click/update/billing?zip=90210', label: 1, domainAgeDays: 2, category: 'Brand Spoofing' },
  { url: 'https://instagram-copyright-appeal.verify-badge.xyz/account/login?case=77219', label: 1, domainAgeDays: 15, category: 'Brand Spoofing' },
  { url: 'https://facebook.security-warning.account-unlock.support/checkpoint/login', label: 1, domainAgeDays: 19, category: 'Brand Spoofing' },
  { url: 'https://whatsapp-web-verify.security-update.online/qr/authenticate?t=88471', label: 1, domainAgeDays: 21, category: 'Brand Spoofing' },
  { url: 'https://linkedin-message-alert.view-document.site/signin/oauth?u=839201', label: 1, domainAgeDays: 13, category: 'Brand Spoofing' },
  { url: 'https://dropbox-shared-file.secure-viewer.xyz/login/download?doc=Q4_Payroll.pdf', label: 1, domainAgeDays: 17, category: 'Brand Spoofing' },
  { url: 'https://adobe-cloud-document.sign-invoice.top/verify/credential?file=99381', label: 1, domainAgeDays: 9, category: 'Brand Spoofing' },
  { url: 'https://binance-kyc-verification.wallet-unlock.cfd/account/security?code=4419', label: 1, domainAgeDays: 5, category: 'Crypto Phishing' },
  { url: 'https://coinbase-wallet-recovery.verify-seed.xyz/auth/confirm?session=77a9e1', label: 1, domainAgeDays: 4, category: 'Crypto Phishing' },

  { url: 'https://stripe-merchant-payout.account-verify.work/billing/update-bank', label: 1, domainAgeDays: 16, category: 'Fintech Phishing' },
  { url: 'https://github-security-alert.token-verify.xyz/settings/oauth/confirm', label: 1, domainAgeDays: 11, category: 'Developer Phishing' },
  { url: 'https://steam-community-gift.claim-reward.ru/login/trade?offer=991827', label: 1, domainAgeDays: 24, category: 'Gaming Phishing' },
  { url: 'https://google-workspace-admin.password-reset.info/sso/verify?domain=corp', label: 1, domainAgeDays: 28, category: 'Brand Spoofing' },
  { url: 'http://www.paypal.com@185.199.108.45/webscr/login.php?verify=account', label: 1, domainAgeDays: 0, category: 'At-Symbol Trick' },
  { url: 'https://secure.chase.com@verify-banking-session.xyz/login/confirm', label: 1, domainAgeDays: 8, category: 'At-Symbol Trick' },
  { url: 'http://appleid.apple.com@account-recovery-center.tk/signin/unlock', label: 1, domainAgeDays: 12, category: 'At-Symbol Trick' },
  { url: 'https://login.microsoft.com@portal-auth-check.top/oauth/password', label: 1, domainAgeDays: 6, category: 'At-Symbol Trick' },
  { url: 'http://accounts.google.com@mail-security-alert.ml/verify/credential', label: 1, domainAgeDays: 9, category: 'At-Symbol Trick' },
  { url: 'https://www.amazon.com@order-refund-claim.click/billing/confirm', label: 1, domainAgeDays: 5, category: 'At-Symbol Trick' },

  { url: 'https://xn--pple-43d.com/icloud/verify-account/login?id=847291', label: 1, domainAgeDays: 14, category: 'Punycode Homograph' },
  { url: 'https://xn--pypal-4ve.com/signin/webscr?cmd=_account-update', label: 1, domainAgeDays: 19, category: 'Punycode Homograph' },
  { url: 'https://xn--microsft-96a.com/office/login/authenticate', label: 1, domainAgeDays: 11, category: 'Punycode Homograph' },
  { url: 'https://xn--amazn-9ua.com/prime/billing/update-card', label: 1, domainAgeDays: 7, category: 'Punycode Homograph' },
  { url: 'https://xn--bnance-4va.com/wallet/kyc/verify-now', label: 1, domainAgeDays: 13, category: 'Punycode Homograph' },
  { url: 'http://redirect-gateway.xyz/out//https://paypal-secure-verify.tk/login', label: 1, domainAgeDays: 10, category: 'Double-Slash Redirect' },
  { url: 'https://mail-tracker-09.top/go//http://chase-verify-alert.ml/signin', label: 1, domainAgeDays: 16, category: 'Double-Slash Redirect' },
  { url: 'http://click-auth.click/r//https://apple-unlock-center.xyz/account', label: 1, domainAgeDays: 8, category: 'Double-Slash Redirect' },
  { url: 'https://promo-link-74.info/v2//https://netflix-billing-fix.ga/update', label: 1, domainAgeDays: 22, category: 'Double-Slash Redirect' },
  { url: 'http://bit.ly/3xPh1shL0g1nV3r1fy', label: 1, domainAgeDays: 18, category: 'URL Shortener' },

  { url: 'https://tinyurl.com/paypal-account-suspended-9921', label: 1, domainAgeDays: 12, category: 'URL Shortener' },
  { url: 'http://rb.gy/urgent-bank-verify-882', label: 1, domainAgeDays: 9, category: 'URL Shortener' },
  { url: 'https://cutt.ly/apple-id-locked-reset', label: 1, domainAgeDays: 15, category: 'URL Shortener' },
  { url: 'http://is.gd/dhl-customs-payment-2025', label: 1, domainAgeDays: 7, category: 'URL Shortener' },
  { url: 'https://shorturl.at/ms365-password-expire', label: 1, domainAgeDays: 11, category: 'URL Shortener' },
  { url: 'https://secure-login-update-account.paypal-resolution-center.support-portal.xyz/auth/verify?u=9a8b7c6d5e4f3a2b1c0d9e8f', label: 1, domainAgeDays: 3, category: 'Obfuscated Long URL' },
  { url: 'http://verify-your-banking-credentials-immediately.account-check-8841.top/signin.php?token=f8a92d7c41b6e03f9a12d54e8c7b&redirect=true&step=verify', label: 1, domainAgeDays: 5, category: 'Obfuscated Long URL' },
  { url: 'https://service.update.billing.card.suspended.verify-now-912.cfd/portal/confirm?x=8f7a6d5c4b3a2e1f9d8c7b6a5e4d3c2b', label: 1, domainAgeDays: 2, category: 'Obfuscated Long URL' },
  { url: 'http://login-auth-session-expired.cloud-mail-9921.gq/owa/auth/logon.aspx?url=https%3A%2F%2Fmail.corp%2F&reason=2&sid=9a8e7d6c5b4a', label: 1, domainAgeDays: 6, category: 'Obfuscated Long URL' },
  { url: 'https://account-verification-required-24h.tax-refund-portal-77.sbs/gov/claim/confirm-bank-details?ref=TX8847291048291', label: 1, domainAgeDays: 4, category: 'Obfuscated Long URL' },

  { url: 'http://webmail-quota-exceeded.it-helpdesk-94.xyz/upgrade/password-confirm.php', label: 1, domainAgeDays: 14, category: 'Credential Harvest' },
  { url: 'https://hr-payroll-direct-deposit.corp-portal-update.top/sso/login?emp=4481', label: 1, domainAgeDays: 19, category: 'Credential Harvest' },
  { url: 'http://e-signature-document-viewer.secure-file-share-88.ml/signin/verify?doc=NDA_2025', label: 1, domainAgeDays: 9, category: 'Credential Harvest' },
  { url: 'https://voicemail-notification-audio.cloud-pbx-77.click/listen/authenticate?ext=304', label: 1, domainAgeDays: 11, category: 'Credential Harvest' },
  { url: 'http://ssl-certificate-renewal.domain-billing-alert.ga/admin/login.php?renew=1', label: 1, domainAgeDays: 13, category: 'Credential Harvest' },
  { url: 'https://crypto-airdrop-claim-2025.wallet-connect-bridge.xyz/verify/seed-phrase', label: 1, domainAgeDays: 3, category: 'Crypto Phishing' },
  { url: 'https://metamask-security-sync.vault-restore-91.top/wallet/unlock?net=eth', label: 1, domainAgeDays: 7, category: 'Crypto Phishing' },
  { url: 'http://ledger-live-firmware-update.recovery-check.cf/validate/device', label: 1, domainAgeDays: 6, category: 'Crypto Phishing' },
  { url: 'https://phantom-wallet-claim.sol-rewards-2025.cfd/connect/verify', label: 1, domainAgeDays: 2, category: 'Crypto Phishing' },
  { url: 'https://trustwallet-kyc-alert.asset-protect.icu/confirm/recovery', label: 1, domainAgeDays: 8, category: 'Crypto Phishing' },

  { url: 'http://support-ticket-9942.account-recovery-help.work/reset/password?uid=8821', label: 1, domainAgeDays: 23, category: 'Credential Harvest' },
  { url: 'https://billing-invoice-overdue.payment-gateway-33.online/pay/confirm-card', label: 1, domainAgeDays: 17, category: 'Billing Scam' },
  { url: 'http://irs-tax-rebate-claim.refund-verify-2025.info/portal/ssn-confirm.html', label: 1, domainAgeDays: 12, category: 'Government Spoof' },
  { url: 'https://hmrc-tax-refund.gov-uk-verify-88.xyz/claim/banking-login', label: 1, domainAgeDays: 9, category: 'Government Spoof' },
  { url: 'http://social-security-alert.benefit-update-71.top/account/validate', label: 1, domainAgeDays: 15, category: 'Government Spoof' },
  { url: 'https://toll-road-unpaid-fee.ezpass-alert-44.click/invoice/pay-now?plate=8821', label: 1, domainAgeDays: 4, category: 'Billing Scam' },
  { url: 'http://utility-disconnect-notice.electric-bill-92.ml/urgent/payment-update', label: 1, domainAgeDays: 18, category: 'Billing Scam' },
  { url: 'https://icloud-storage-full.upgrade-plan-55.xyz/apple/billing/confirm', label: 1, domainAgeDays: 6, category: 'Brand Spoofing' },
  { url: 'http://office365-quarantine-release.mail-guard-81.gq/messages/login?id=991a', label: 1, domainAgeDays: 10, category: 'Credential Harvest' },
  { url: 'https://zoom-meeting-recording.cloud-video-62.top/join/signin?pwd=a8f92d', label: 1, domainAgeDays: 14, category: 'Credential Harvest' },

  { url: 'http://docusign-contract-review.esign-portal-49.xyz/envelope/login?env=7741', label: 1, domainAgeDays: 8, category: 'Credential Harvest' },
  { url: 'https://slack-workspace-invite.team-sso-verify.site/auth/password-check', label: 1, domainAgeDays: 21, category: 'Credential Harvest' },
  { url: 'http://github-actions-billing.dev-account-alert.tk/settings/update-card', label: 1, domainAgeDays: 13, category: 'Developer Phishing' },
  { url: 'https://aws-root-account-alert.cloud-console-verify.xyz/iam/signin?mfa=reset', label: 1, domainAgeDays: 7, category: 'Cloud Phishing' },
  { url: 'http://cloudflare-ddos-check.verify-human-982.top/challenge/login.php', label: 1, domainAgeDays: 11, category: 'Credential Harvest' },
  { url: 'https://shopify-store-suspended.merchant-appeal-77.click/admin/verify', label: 1, domainAgeDays: 5, category: 'E-Commerce Phishing' },
  { url: 'http://ebay-buyer-dispute.resolution-alert-64.ml/signin/confirm-identity', label: 1, domainAgeDays: 16, category: 'E-Commerce Phishing' },
  { url: 'https://airbnb-payout-hold.host-verify-29.xyz/account/update-bank', label: 1, domainAgeDays: 12, category: 'Travel Phishing' },
  { url: 'http://booking-reservation-cancel.hotel-confirm-83.ga/billing/verify-card', label: 1, domainAgeDays: 9, category: 'Travel Phishing' },
  { url: 'https://fedex-customs-clearance.parcel-release-41.cfd/pay/fee?track=FX99281', label: 1, domainAgeDays: 4, category: 'Logistics Phishing' },

  { url: 'http://94.156.66.102/webmail/roundcube/login.php?session=expired', label: 1, domainAgeDays: 0, category: 'IP Phishing' },
  { url: 'https://login.verify.secure.account.bank-portal-773.xyz/auth/step1?token=8847a9c1', label: 1, domainAgeDays: 5, category: 'Deep Subdomain' },
  { url: 'http://update.billing.card.confirm.member-center-29.top/index.php?cmd=verify', label: 1, domainAgeDays: 11, category: 'Deep Subdomain' },
  { url: 'https://portal.sso.auth.login.employee-benefits-61.info/validate/credentials', label: 1, domainAgeDays: 27, category: 'Deep Subdomain' },
  { url: 'http://secure-check-991.ru/paypal/confirm-wallet/index.html', label: 1, domainAgeDays: 19, category: 'Brand Spoofing' },
  // Subtle/harder phishing edge cases (clean-looking HTTPS .com/.org domains with short age or minimal lexical clues)
  { url: 'https://client-billing-desk.com/portal/login', label: 1, domainAgeDays: 22, category: 'Subtle Phishing' },
  { url: 'https://parceltrack-express.com/delivery/confirm', label: 1, domainAgeDays: 14, category: 'Subtle Phishing' },
  { url: 'https://account-desk.org/verify?id=49102', label: 1, domainAgeDays: 31, category: 'Subtle Phishing' },
  { url: 'https://securemail-access.net/owa/signin', label: 1, domainAgeDays: 19, category: 'Subtle Phishing' },
  { url: 'https://member-reward-hub.com/claim/gift', label: 1, domainAgeDays: 42, category: 'Subtle Phishing' },
];

export const BENCHMARK_DATASET: DatasetRecord[] = RAW_BENCHMARK_TUPLES.map((item, idx) => ({
  id: `URL-${String(idx + 1).padStart(3, '0')}`,
  url: item.url,
  label: item.label,
  domainAgeDays: item.domainAgeDays,
  category: item.category,
  source: 'UCI/Kaggle Benchmark',
}));

export function enrichDataset(records: DatasetRecord[]): EnrichedDatasetRecord[] {
  return records.map((rec) => ({
    ...rec,
    analysis: extractUrlFeatures(rec.url, {
      domainAgeDays: rec.domainAgeDays,
      domainAgeSource: 'dataset',
    }),
  }));
}

export function parseUploadedCsv(csvText: string): {
  records: DatasetRecord[];
  errors: string[];
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      records: [],
      errors: ['CSV must include a header row and at least 1 data row (columns: url,label[,domain_age_days]).'],
    };
  }

  const header = lines[0].toLowerCase().split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
  const urlIdx = header.findIndex((h) => h === 'url' || h === 'link' || h === 'domain');
  const labelIdx = header.findIndex(
    (h) => h === 'label' || h === 'status' || h === 'class' || h === 'result' || h === 'is_phishing'
  );
  const ageIdx = header.findIndex(
    (h) => h === 'domain_age_days' || h === 'domain_age' || h === 'age_days' || h === 'age'
  );

  if (urlIdx === -1 || labelIdx === -1) {
    return {
      records: [],
      errors: ['Header must include "url" and "label" columns (label values: 0/1 or safe/phishing or benign/bad).'],
    };
  }

  const records: DatasetRecord[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    // Minimal RFC-4180 CSV line splitter handling quoted commas
    const cols: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let c = 0; c < lines[i].length; c++) {
      const ch = lines[i][c];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cols.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cols.push(current.trim());

    const rawUrl = cols[urlIdx]?.replace(/^"|"$/g, '').trim();
    const rawLabel = cols[labelIdx]?.replace(/^"|"$/g, '').trim().toLowerCase();

    if (!rawUrl) {
      errors.push(`Row ${i + 1}: missing URL.`);
      continue;
    }

    let parsedLabel: UrlLabel | null = null;
    if (['1', 'phishing', 'bad', 'malicious', 'true', 'yes', '-1'].includes(rawLabel)) {
      parsedLabel = 1;
    } else if (['0', 'safe', 'good', 'benign', 'legitimate', 'false', 'no'].includes(rawLabel)) {
      parsedLabel = 0;
    }

    if (parsedLabel === null) {
      errors.push(`Row ${i + 1}: unrecognized label "${rawLabel}".`);
      continue;
    }

    let domainAgeDays: number;
    if (ageIdx !== -1 && cols[ageIdx] !== undefined && cols[ageIdx] !== '' && !Number.isNaN(Number(cols[ageIdx]))) {
      domainAgeDays = Math.max(0, Math.round(Number(cols[ageIdx])));
    } else {
      // Deterministic extraction fallback when domain age column is absent in Kaggle URL-only CSVs
      const tempAnalysis = extractUrlFeatures(rawUrl);
      domainAgeDays = tempAnalysis.features.domainAgeDays;
    }

    records.push({
      id: `CSV-${String(records.length + 1).padStart(3, '0')}`,
      url: rawUrl,
      label: parsedLabel,
      domainAgeDays,
      category: parsedLabel === 1 ? 'Uploaded Phishing' : 'Uploaded Safe',
      source: 'Custom CSV',
    });
  }

  return { records, errors };
}

export function exportFeatureMatrixCsv(records: EnrichedDatasetRecord[]): string {
  const headers = ['id', 'url', 'label', 'label_text', 'category', ...FEATURE_KEYS];
  const escape = (val: string | number) => {
    const str = String(val);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const rows = records.map((r) => [
    r.id,
    r.url,
    r.label,
    r.label === 1 ? 'Phishing' : 'Safe',
    r.category,
    ...FEATURE_KEYS.map((k) => r.analysis.features[k]),
  ]);

  return [headers.join(','), ...rows.map((row) => row.map(escape).join(','))].join('\n');
}

export const SAMPLE_SCAN_URLS: Array<{ label: string; url: string; expected: 'Safe' | 'Phishing' }> = [
  {
    label: 'IP + PayPal Lure',
    url: 'http://185.234.72.19/paypal-login/webscr.php?cmd=_verify-account&session=9a8e7d6c',
    expected: 'Phishing',
  },
  {
    label: 'Brand Subdomain Spoof',
    url: 'https://secure.login.apple.icloud-support-alert.xyz/verify/account?id=9918273',
    expected: 'Phishing',
  },
  {
    label: 'At-Symbol Authority Trick',
    url: 'http://www.chase.com@verify-banking-session.tk/login/confirm-card',
    expected: 'Phishing',
  },
  {
    label: 'Punycode Homograph',
    url: 'https://xn--pypal-4ve.com/signin/webscr?cmd=_account-update',
    expected: 'Phishing',
  },
  {
    label: 'GitHub Repository',
    url: 'https://github.com/scikit-learn/scikit-learn/tree/main/sklearn/ensemble',
    expected: 'Safe',
  },
  {
    label: 'UCI ML Repository',
    url: 'https://archive.ics.uci.edu/dataset/327/phishing+websites',
    expected: 'Safe',
  },
  {
    label: 'Stripe API Docs',
    url: 'https://stripe.com/docs/api/payment_intents/create',
    expected: 'Safe',
  },
];
