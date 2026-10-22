
function addElement(textContent) {
	const element = document.createElement('p');
	element.textContent = textContent;
	document.body.appendChild(element);
	return element;
}

function addLinkElement(href, linkText, afterText) {
	const element = document.createElement('a');
	element.href = href;
	element.innerText = linkText;
	document.body.appendChild(element);
	const textNode = document.createTextNode(afterText);
	element.after(textNode);
}

function addUpdateGuideElement() {
	addElement('拡張機能を最新バージョンに更新しても直らない場合は、開発者に連絡してください。');
}

async function main() {
	const storage = browser.storage.local;
	const storageItems = await storage.get(null);

	const fetchError = storageItems['fetchError'];
	if (fetchError === 'notLoggedIn') {
		addElement('ポイントを取得できませんでした。');
		addLinkElement(
			'https://www.amazon.co.jp',
			'Amazon.co.jp',
			' にログインしてください。'
		);
	} else if (fetchError === 'notFound') {
		addElement('Amazon のページからポイントを読み取れませんでした。');
		addUpdateGuideElement();
	}

	if (storageItems['limitedPoints'] == null) {
		if (fetchError == null) {
			addElement('データがありません。');
			addLinkElement(
				'https://www.amazon.co.jp',
				'Amazon.co.jp',
				' にアクセスすることでデータを取得できます。'
			);
		}
		return;
	}

	if (fetchError != null) {
		addElement('以下は前回取得した値です。');
	}

	addElement(`期間限定ポイント: ${storageItems['limitedPoints']}`);

	const expiration = storageItems['limitedPointsExpiration'];
	let expirationString;
	if (expiration != null) {
		expirationString = new Date(expiration).toLocaleDateString(
			"ja-JP",
			{
				year: "numeric",
				month: "2-digit",
				day: "2-digit"
			}
		);
	} else {
		expirationString = '-';
	}
	addElement(`最短有効期限: ${expirationString}`);

	const lastUpdate = new Date(storageItems['lastUpdate']);
	const lastUpdateString = lastUpdate.toLocaleTimeString(
		"ja-JP",
		{
			year: "numeric",
			month: "2-digit",
			day: "2-digit",
			hour12: false
		}
	);
	addElement(`最終更新日時: ${lastUpdateString}`);

	if (fetchError == null && storageItems['fetchWarnings']?.length > 0) {
		addElement('Amazon のページの一部を読み取れませんでした。表示されている値が正しくない可能性があります。');
		addUpdateGuideElement();
	}
}

main();
