//  Abdulkader Alrezej
(function () {
  'use strict';
  const auth = window.SYHMAuth;
  const displayKey = 'c77d40d9c4a6b7e4dfbc1b69440568d9067053bfd9affd702d052a453bd1701f';
  const boot = '0cec610bf6dee6d66558e383f2de766a';
  const box = {
    v: 1,
    sid: '6e384d100a97ee16cac05b33653b6aa8',
    nonce: '1b1d2a038c2c85af86d68989f344499c',
    cipher: '59c9bc9c06cdb584f7b93e6ae8617fc43fb449275a8a2c28f8d5ae2949c4b160f71bf4a806d7d20684a4f006a9782114cec2dee99e5bc3cd65f549ed58800e631c7363830ee56cb4bb149120dd77f500b110fc41bcf5770f2424353461bc0c429adf4316094efe996b6ad7217a661f2f9cd79aa4bfd15705cf9c182f0b5f639f1b0d543b167085e3a6c415ef56072b43b535135ca82cd49c6fcb2e8422ec42d3860b25ac2f39740bf20a22c7ae4940912161b951fcd6f9ff7356a3a4855a8b8519b307a0c3e03a6de869201319ee0eb1b1b0ce50c8217ff779b773354fefbd12cbf052bd3571b553a6e096d7dfcda2323f9656dc17cb89de8717e41f55b4b7aebb7ded9a3d491184baa6baebadfb4c7b766e74a273be9ad142b090b531069558ed7137',
    tag: '8a3a7c5c332e0a12a1140e42e182f6ab08cc743fcb658c9b5cd6cd9c2bc9ec1e406147f9b92e05c9d98e131b906c243e9c8ac071a4f7a32dfcb38a3754ebcc58'
  };
  try {
    const clear = auth.open(auth.unhex(displayKey), box, {boot, sid: box.sid});
    const credit = JSON.parse(new TextDecoder().decode(clear));
    function render() {
      const { t } = window.SyLanguage;
      for (const link of document.querySelectorAll('[data-credit-link]')) {
        const details = credit[link.dataset.creditLink];
        const url = new URL(details.url);
        if (url.protocol !== 'https:') continue;
        link.href = url.href;
        link.textContent = t(details.label, link.dataset.creditLink === 'page' ? 'Facebook page' : 'Contact the developer');
        link.hidden = false;
      }
      for (const byline of document.querySelectorAll('.developer-credit')) {
        const name = document.createElement('bdi');
        name.dir = 'ltr';
        name.textContent = credit.name;
        byline.replaceChildren(t(credit.prefix, 'Developed by '), name);
        byline.hidden = false;
      }
    }
    render();
    window.addEventListener('sytm:language', render);
  } catch (error) {
    console.warn('Unable to display site attribution', error);
  }
})();
