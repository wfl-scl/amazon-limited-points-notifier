// 更新間隔 (秒)
const updateInterval = 60;
// 挿入されるHTML要素のID
const limitedPointsElementId = 'extension-limited-points';

function getElementAsync(parent, selector) {
	return new Promise(resolve => {
		if (parent.querySelector(selector)) {
			return resolve(parent.querySelector(selector));
		}
		const observer = new MutationObserver(_ => {
			if (parent.querySelector(selector)) {
				observer.disconnect();
				resolve(parent.querySelector(selector));
			}
		});
		observer.observe(parent, {
			childList: true,
			subtree: true
		});
	});
}

// 文字がlabelだけの要素を探し、その次の要素に書かれた数値を返す
// data-testidで見つからないときの予備
function findValueByLabel(document, label) {
	for (const element of document.querySelectorAll('body *')) {
		if (element.childElementCount !== 0 || element.textContent.trim() !== label) {
			continue;
		}
		const value = element.nextElementSibling?.textContent.trim();
		if (value != null && /^[\d,]+$/.test(value)) {
			return value;
		}
	}
	return null;
}

async function fetchLimitedPointsAsync() {
	const response = await fetch('https://www.amazon.co.jp/mypoints');
	const html = await response.text();
	const document = new DOMParser().parseFromString(html, 'text/html');
	const fetchWarnings = [];
	const points = document.querySelector(
		'[data-testid="time-limited-points-value"]' // 期間限定ポイント
		//'[data-testid="regular-points-value"]' // 通常ポイント
	);
	let limitedPoints = points?.textContent.trim();
	if (limitedPoints == null) {
		limitedPoints = findValueByLabel(document, '期間限定ポイント');
		if (limitedPoints == null) {
			// ログインしていないとログイン画面へリダイレクトされる
			// ログイン画面のURLは途中で変わるので、リダイレクトされたかだけを見る
			return {
				fetchError: response.redirected ? 'notLoggedIn' : 'notFound'
			};
		}
		fetchWarnings.push('pointsFoundByLabel');
	}
	const result = {
		limitedPoints: limitedPoints,
		fetchError: null,
		fetchWarnings: fetchWarnings
	};
	// 有効期限が複数あると行も複数になると見て、最も早いものを取る
	const expirations = document.querySelectorAll(
		'[data-testid="expiry-row"] .display-expiry-date-text' // 期間限定ポイント
		//'[data-testid="regular-points-expired-date"] .display-expiry-date-text' // 通常ポイント
	);
	// textContentは後から設定されるっぽいのでdatasetから取得する
	const timestamps = Array.from(expirations)
		.map(expiration => parseInt(expiration.dataset['dateTimestamp']))
		.filter(milliseconds => !Number.isNaN(milliseconds));
	if (timestamps.length > 0) {
		const milliseconds = Math.min(...timestamps);
		result['limitedPointsExpiration'] = new Date(milliseconds).toISOString();
	} else {
		result['limitedPointsExpiration'] = null;
		if (limitedPoints !== '0') {
			// 期間限定ポイントが残っていれば有効期限も表示されているはず
			fetchWarnings.push('expirationNotFound');
		}
	}
	return result;
}

async function tryAddLimitedPointElementAsync(limitedPoints) {
	const pointsElement = document.querySelector('#nav-discobar-jppoints-link');
	if (pointsElement == null) {
		// ヘッダーにAmazonポイントが表示されていない
		return false;
	}
	if (pointsElement.querySelector(`#${limitedPointsElementId}`)) {
		// 挿入済み
		return false;
	}
	let tagName, color;
	if (limitedPoints !== '0') {
		tagName = 'b';
		color = '#ff0000';
	} else {
		tagName = 'span';
		color = '#808080';
	}
	const limitedPointsElement = document.createElement(tagName);
	limitedPointsElement.id = limitedPointsElementId;
	limitedPointsElement.textContent = ` (${limitedPoints})`;
	limitedPointsElement.style.cssText = `color: ${color}`;

	// limitedPointsElement.addEventListener('mouseover', _ => console.log('mouseover'));
	// limitedPointsElement.addEventListener('mouseout', _ => console.log('mouseout'));

	// Amazonポイント表示完了まで待つ
	// browser.tabs.onUpdated の'complete'よりも後に表示される
	await getElementAsync(pointsElement, '.nav-b');

	pointsElement.appendChild(limitedPointsElement);
	return true;
}

async function mainAsync() {
	const storage = browser.storage.local;
	const storageItems = await storage.get(null);

	let updateRequired;
	if (storageItems['lastFetch'] != null) {
		const lastFetch = new Date(storageItems['lastFetch']);
		updateRequired = new Date() > lastFetch.setSeconds(lastFetch.getSeconds() + updateInterval);
	} else {
		updateRequired = true;
	}

	if (updateRequired) {
		// 取得に失敗したときは前回取得した値を残す
		const fetchResult = await fetchLimitedPointsAsync();
		Object.assign(storageItems, fetchResult);
		const now = new Date().toISOString();
		storageItems['lastFetch'] = now;
		if (fetchResult['fetchError'] == null) {
			storageItems['lastUpdate'] = now;
		}
		storage.set(storageItems);

		// background側に通知
		browser.runtime.sendMessage({
			type: 'updated',
			storageItems: storageItems
		});
	}

	if (storageItems['limitedPoints'] != null) {
		await tryAddLimitedPointElementAsync(storageItems['limitedPoints']);
	}
}

mainAsync();
