// Patch R2-Explorer dashboard UI to Chinese.
//
// IMPORTANT: only touch *UI facing* strings. Earlier versions did a blanket
// "replace every quoted English word", which silently rewrote identifiers that
// just happen to be identical English words, e.g.
//   - axios:  isFile=kindOfTest("File")   -> broken file detection
//   - icons:  icon:"folder" / name:"folder" -> Material icon name replaced
//   - pdf.js: get("Name") / get("Size") / get("Filter") -> broken PDF parsing
// so uploads became 2-byte objects and the folder icon showed raw text.
//
// Strategy:
//   1. short labels  -> only inside `label:"..."` and `createTextVNode("...")`
//   2. long phrases  -> exact quoted match (unique enough to be safe)
const fs = require('fs');
const path = require('path');

const assetsDir = path.join(
	__dirname,
	'node_modules',
	'r2-explorer',
	'dashboard',
	'assets',
);

if (!fs.existsSync(assetsDir)) {
	console.log('[patch-locale] Assets dir not found, skipping.');
	process.exit(0);
}

// Short UI labels: applied to `label:"EN"` and `createTextVNode("EN")` only.
const LABELS = [
	// nav / actions
	['Files', '文件'],
	['Email', '邮件'],
	['Info', '信息'],
	['New', '新建'],
	['Create', '创建'],
	['Delete', '删除'],
	['Upload', '上传'],
	['Download', '下载'],
	['Edit', '编辑'],
	['Rename', '重命名'],
	['Copy', '复制'],
	['Move', '移动'],
	['Cancel', '取消'],
	['Save', '保存'],
	['Close', '关闭'],
	['Update', '更新'],
	['File', '文件'],
	['Link', '链接'],
	['Search', '搜索'],
	['Refresh', '刷新'],
	['Read only', '只读'],
	// table columns / fields
	['Name', '名称'],
	['Size', '大小'],
	['Key', '键'],
	['Value', '值'],
	['Actions', '操作'],
	['Status', '状态'],
	['Created', '创建时间'],
	['Downloads', '下载次数'],
	['Bucket', '存储桶'],
	['Last Modified', '最后修改时间'],
	// share UI
	['Manage Shares', '管理分享'],
	['Update Metadata', '更新元数据'],
	['Password (optional)', '密码（可选）'],
	['Max Downloads (optional)', '最大下载次数（可选）'],
	['Expires in (hours, 0 = never)', '过期时间（小时，0 = 永不过期）'],
	// login
	['Username', '用户名'],
	['Password', '密码'],
	['Remember me', '记住我'],
	// misc
	['OK', '确定'],
	['Clear', '清除'],
	['Reset', '重置'],
	['Remove', '移除'],
	['Filter', '筛选'],
];

// Long, distinctive phrases: safe to replace as exact quoted strings.
const PHRASES = [
	// login page
	['Sign in', '登录'],
	['Enter your email address and password', '请输入您的账号和密码'],
	['admin panel', '管理后台'],
	// empty / loading states
	['This folder is empty', '此文件夹为空'],
	['Drop files to upload', '拖拽文件到此处上传'],
	['Loading...', '加载中...'],
	['No data available', '暂无数据'],
	['No matching records found', '未找到匹配记录'],
	['No matching nodes found', '未找到匹配节点'],
	['No nodes available', '无可用节点'],
	// dialogs
	['New File Name', '新文件名'],
	['New Folder Name', '新文件夹名'],
	['Manage Share Links', '管理分享链接'],
	['View and manage all share links', '查看和管理所有分享链接'],
	['Leave empty for no password protection', '留空则不设密码保护'],
	['Direct link via public domain', '公开域名直接链接'],
	['Link to view in dashboard', '在仪表板中查看的链接'],
	['Revoke Share Link', '撤销分享链接'],
	// notifications
	['Files Uploaded!', '文件上传完成！'],
	['File deleted!', '文件已删除！'],
	['Folder deleted!', '文件夹已删除！'],
	['File Updated!', '文件已更新！'],
	['File renamed!', '文件已重命名！'],
	['File duplicated!', '文件已复制！'],
	['Folder duplicated!', '文件夹已复制！'],
	['Share link created!', '分享链接已创建！'],
	['Share link revoked', '分享链接已撤销'],
	['Failed to create share link', '创建分享链接失败'],
	['Failed to revoke share link', '撤销分享链接失败'],
	// clipboard
	['Copy Public URL', '复制公开链接'],
	['Copy Internal Link', '复制内部链接'],
	['Copied to clipboard!', '已复制到剪贴板！'],
	['Link to file copied to clipboard!', '文件链接已复制到剪贴板！'],
	['Public URL copied to clipboard!', '公开链接已复制到剪贴板！'],
	// errors
	['Incorrect Password', '密码错误'],
	['No password given', '未提供密码'],
	['Network Error', '网络错误'],
	['Request aborted', '请求已中止'],
	['File is too big to preview.', '文件过大，无法预览。'],
	['No more emails to load', '没有更多邮件可加载'],
	['This email has no HTML or text content', '此邮件没有 HTML 或文本内容'],
];

function processFile(filePath) {
	let content = fs.readFileSync(filePath, 'utf8');
	const original = content;

	for (const [en, zh] of LABELS) {
		content = content.split('label:"' + en + '"').join('label:"' + zh + '"');
		content = content
			.split('createTextVNode("' + en + '")')
			.join('createTextVNode("' + zh + '")');
	}

	for (const [en, zh] of PHRASES) {
		content = content.split('"' + en + '"').join('"' + zh + '"');
		content = content.split("'" + en + "'").join("'" + zh + "'");
	}

	return content !== original ? content : null;
}

const files = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
let changed = 0;
for (const file of files) {
	const result = processFile(path.join(assetsDir, file));
	if (result) {
		fs.writeFileSync(path.join(assetsDir, file), result, 'utf8');
		console.log('[patch-locale] Patched:', file);
		changed++;
	}
}
console.log('[patch-locale] Done! Patched', changed, 'of', files.length, 'JS files.');
