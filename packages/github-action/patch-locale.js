// Patch R2-Explorer dashboard UI to Chinese
const fs = require('fs');
const path = require('path');

const dashboardDir = path.join(__dirname, 'node_modules', 'r2-explorer', 'dashboard');

if (!fs.existsSync(dashboardDir)) {
  console.log('[patch-locale] Dashboard not found, skipping.');
  process.exit(0);
}

// Collect all JS files in assets
const assetsDir = path.join(dashboardDir, 'assets');
if (!fs.existsSync(assetsDir)) {
  console.log('[patch-locale] Assets dir not found.');
  process.exit(0);
}

const replacements = [
  // Login page
  ['Sign in', '登录'],
  ['Sign in.', '登录'],
  ['Username', '用户名'],
  ['Password', '密码'],
  ['Remember me', '记住我'],
  ['admin panel', '管理后台'],
  ['Enter your email address and password', '请输入您的账号和密码'],
  // Main nav
  ['Files', '文件'],
  ['Email', '邮件'],
  ['Info', '信息'],
  ['New', '新建'],
  // File operations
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
  ['folder', '文件夹'],
  ['Folder', '文件夹'],
  ['File', '文件'],
  ['Link', '链接'],
  ['Search', '搜索'],
  ['Refresh', '刷新'],
  ['Read only', '只读'],
  ['Loading', '加载中'],
  // Context menu / dialogs
  ['This folder is empty', '此文件夹为空'],
  ['Drop files to upload', '拖拽文件到此处上传'],
  ['No data available', '暂无数据'],
  ['No matching records found', '未找到匹配记录'],
  ['Last Modified', '最后修改时间'],
  ['Size', '大小'],
  ['Name', '名称'],
  ['Key', '键'],
  ['Value', '值'],
  ['Actions', '操作'],
  ['Status', '状态'],
  ['Manage Shares', '管理分享'],
  ['Manage Share Links', '管理分享链接'],
  ['View and manage all share links', '查看和管理所有分享链接'],
  ['Copy Public URL', '复制公开链接'],
  ['Copy Internal Link', '复制内部链接'],
  ['Share File', '分享文件'],
  ['Share Link Created!', '分享链接已创建！'],
  ['Share link created!', '分享链接已创建！'],
  ['Share link revoked', '分享链接已撤销'],
  ['Revoke Share Link', '撤销分享链接'],
  ['Update Metadata', '更新元数据'],
  ['Public URL copied to clipboard!', '公开链接已复制到剪贴板！'],
  ['Copied to clipboard!', '已复制到剪贴板！'],
  ['Link to file copied to clipboard!', '文件链接已复制到剪贴板！'],
  ['Direct link via public domain', '公开域名直接链接'],
  ['Link to view in dashboard', '在仪表板中查看的链接'],
  ['Password (optional)', '密码（可选）'],
  ['Max Downloads (optional)', '最大下载次数（可选）'],
  ['Leave empty for no password protection', '留空则不设密码保护'],
  ['Expires in (hours, 0 = never)', '过期时间（小时，0=永不过期）'],
  ['Created', '创建时间'],
  ['Downloads', '下载次数'],
  ['Bucket', '存储桶'],
  ['OK', '确定'],
  ['Failed to create share link', '创建分享链接失败'],
  ['Failed to revoke share link', '撤销分享链接失败'],
  ['Incorrect Password', '密码错误'],
  ['No password given', '未提供密码'],
  ['Default Font', '默认字体'],
  ['Font Size', '字体大小'],
  ['Toggle Fullscreen', '切换全屏'],
  ['View Source', '查看源文件'],
  ['No matching nodes found', '未找到匹配节点'],
  ['Please type something', '请输入内容'],
  ['Must be in new state before drawing', '必须处于新状态才能绘制'],
  ['The worker has been disabled.', 'Worker 已禁用。'],
  ['Unable to initialize viewer', '无法初始化查看器'],
  ['Unable to get page for page view', '无法获取页面视图'],
  ['Unable to read document outline.', '无法读取文档大纲。'],
  ['Unable to read page labels.', '无法读取页面标签。'],
  ['Unable to read permissions.', '无法读取权限。'],
  ['No more emails to load', '没有更多邮件可加载'],
  ['This email has no HTML or text content', '此邮件没有 HTML 或文本内容'],
  ['File is too big to preview.', '文件过大，无法预览。'],
  ['Network Error', '网络错误'],
  ['Request aborted', '请求已中止'],
  ['File deleted!', '文件已删除！'],
  ['File renamed!', '文件已重命名！'],
  ['File duplicated!', '文件已复制！'],
  ['File Updated!', '文件已更新！'],
  ['Files Uploaded!', '文件上传完成！'],
  ['Folder deleted!', '文件夹已删除！'],
  ['Folder duplicated!', '文件夹已复制！'],
];

const assets = fs.readdirSync(assetsDir).filter(f => f.endsWith('.js'));
let totalReplaced = 0;

for (const file of assets) {
  const filePath = path.join(assetsDir, file);
  let content = fs.readFileSync(filePath, 'utf8');
  let fileChanged = false;
  
  for (const [en, zh] of replacements) {
    // Use exact string replacement - match quoted and unquoted
    const before = content;
    content = content.split('"' + en + '"').join('"' + zh + '"');
    content = content.split("'" + en + "'").join("'" + zh + "'");
    // Also as plain text in templates
    content = content.split('>' + en + '<').join('>' + zh + '<');
    if (content !== before) {
      fileChanged = true;
      totalReplaced++;
    }
  }
  
  if (fileChanged) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log('[patch-locale] Patched:', file);
  }
}

console.log('[patch-locale] Done! Replaced strings in', assets.length, 'files,', totalReplaced, 'replacements made.');
