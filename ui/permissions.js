export const allDepartments=['Security','HR','Sales','Marketing','Procurement','Accounts'];
export const hasRole=(user,role)=>!!user&&(user.role===role||user.roles?.includes(role));
export const isManager=user=>!!user&&['manager','director','chief'].some(role=>hasRole(user,role));
export const isGlobal=user=>hasRole(user,'admin')||isManager(user);
export const canReadDepartment=(user,department)=>!!user&&(isGlobal(user)||user.department===department);
export const canWriteDepartment=(user,department)=>!!user&&(user.role==='admin'||['head','officer'].includes(user.role)&&user.department===department);
export const canEditOwned=(user,record,department)=>canWriteDepartment(user,department)&&(user.role!=='officer'||record?.createdBy===user.id);
export const canReviewReport=(user,report)=>!!user&&report.createdBy!==user.id&&canReadDepartment(user,report.department)&&(isManager(user)||user.role==='head');
export const canEditReport=(user,report)=>canWriteDepartment(user,report.department)&&(user.role==='admin'||report.createdBy===user.id)&&['Draft','Changes requested'].includes(report.status);
export const canReadSecurity=user=>canReadDepartment(user,'Security');
export const canWriteSecurity=user=>canWriteDepartment(user,'Security');
export const canManageClients=user=>user?.role==='admin'||user?.role==='head'&&user.department==='Security';
export function visibleWorkspace(data,user){return {version:1,bookings:canReadSecurity(user)?data.bookings:[],projects:canReadSecurity(user)?data.projects:[],clients:canReadSecurity(user)?data.clients:[],activities:data.activities.filter(a=>canReadDepartment(user,a.department)),reports:data.reports.filter(r=>canReadDepartment(user,r.department)&&(r.status!=='Draft'||r.createdBy===user.id||user.role==='admin'))};}
export function visiblePages(user){return ['overview','departments',...(canReadSecurity(user)?['security','emergencies','consolidated','monthly','projects','clients']:[]),'reports','ai-summaries','notifications',...((hasRole(user,'admin')||isManager(user))?['requests']:[]),...(hasRole(user,'admin')?['staff']:[]),'access'];}
export const roleName=user=>hasRole(user,'admin')&&hasRole(user,'manager')?'Administrator + Manager':({manager:'Manager',admin:'Administrator',director:'Managing Director',chief:'Chief Officer',head:'Department head',officer:'Department officer'}[user?.role]||'Staff');
export const canReviewCase=(user,record)=>!!user&&record?.createdBy!==user.id&&(isManager(user)||user.role==='head'&&user.department==='Security');
export const canUpdateCase=(user,record)=>canWriteSecurity(user)||record?.status!=='Closed'&&canReviewCase(user,record);
