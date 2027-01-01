"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

type Project = {
  id: string; request_code: string; topic: string; request_type: string; status: string;
  progress: number; quoted_amount: number; created_at: string; deadline: string | null;
  guest_name: string | null; guest_phone: string | null; guest_email: string | null; student_id: string | null; assigned_to: string | null;
  institution_id: string | null; department_name: string | null; support_scope: string | null; chapters: string[] | null;
  implementation_required: boolean; powerpoint_required: boolean; formatting_review_required: boolean; instructions: string | null;
};
type Milestone = { id: string; title: string; description: string | null; sort_order: number; status: string; due_date: string | null };
type Comment = { id: string; author_id: string; body: string; is_internal: boolean; created_at: string };
type DocumentRow = { id: string; file_name: string; storage_path: string; file_size: number | null; is_student_visible: boolean; created_at: string };
type Notice = { id: string; title: string; body: string; read_at: string | null; created_at: string };
type AccountabilityRow = { id:string; request_id:string|null; actor_id:string|null; event_type:string; details:Record<string,any>; created_at:string; actor_name:string; request_label:string };
type PendingInstitution = { id:string; name:string; created_at:string };

const statuses: Record<string,string> = {
  submitted: "Submitted", reviewed: "Reviewed", in_progress: "In progress",
  awaiting_student: "Awaiting student", revision: "Revision", completed: "Completed", cancelled: "Cancelled"
};
const milestoneStatuses: Record<string,string> = {
  pending: "Not started", in_progress: "In progress", submitted: "Submitted",
  revision: "Needs revision", approved: "Approved", completed: "Completed", blocked: "Blocked"
};
const money = (n:number) => new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:0}).format(n || 0);
let supabase: SupabaseClient | null = null;
function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("ProjectHQ is still being configured. Please try again later.");
  if (!supabase) supabase = createClient(url,key);
  return supabase;
}
const date = (value:string) => new Date(value).toLocaleDateString("en-NG",{day:"numeric",month:"short",year:"numeric"});
const fileSize = (n:number) => n < 1024*1024 ? Math.ceil(n/1024)+" KB" : (n/1024/1024).toFixed(1)+" MB";

export default function DashboardPage() {
  const [user,setUser] = useState<User|null>(null);
  const [role,setRole] = useState("student");
  const [projects,setProjects] = useState<Project[]>([]);
  const [selected,setSelected] = useState<Project|null>(null);
  const [selectedInstitutionName,setSelectedInstitutionName] = useState("");
  const [milestones,setMilestones] = useState<Milestone[]>([]);
  const [comments,setComments] = useState<Comment[]>([]);
  const [documents,setDocuments] = useState<DocumentRow[]>([]);
  const [notices,setNotices] = useState<Notice[]>([]);
  const [accountabilityRows,setAccountabilityRows] = useState<AccountabilityRow[]>([]);
  const [paymentRequestId,setPaymentRequestId] = useState("");
  const [paymentReference,setPaymentReference] = useState("");
  const [paymentAmount,setPaymentAmount] = useState("");
  const [paymentOutcome,setPaymentOutcome] = useState("verified");
  const [paymentNotes,setPaymentNotes] = useState("");
  const [alertsEnabled,setAlertsEnabled] = useState(true);
  const [notificationMenuOpen,setNotificationMenuOpen] = useState(false);
  const [announcementTitle,setAnnouncementTitle] = useState("");
  const [announcementBody,setAnnouncementBody] = useState("");
  const [announcementAudience,setAnnouncementAudience] = useState("all");
  const [staff,setStaff] = useState<{id:string;full_name:string;role:string}[]>([]);
  const [milestoneTitle,setMilestoneTitle] = useState("");
  const [milestoneDescription,setMilestoneDescription] = useState("");
  const [milestoneDueDate,setMilestoneDueDate] = useState("");
  const [editingMilestoneId,setEditingMilestoneId] = useState<string|null>(null);
  const [workloadFilter,setWorkloadFilter] = useState<string|null>(null);
  const [pendingInstitutions,setPendingInstitutions] = useState<PendingInstitution[]>([]);
  const [internalNote,setInternalNote] = useState(false);
  const [comment,setComment] = useState("");
  const [filter,setFilter] = useState("all");
  const [searchQuery,setSearchQuery] = useState("");
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [message,setMessage] = useState("");
  const admin = role === "admin" || role === "staff";

  const loadProjects = useCallback(async () => {
    const c = db();
    const {data,error} = await c.from("project_requests").select("*").order("created_at",{ascending:false});
    if (error) throw error;
    setProjects((data || []) as Project[]);
  },[]);

  const loadAccountability = useCallback(async () => {
    const c = db();
    const {data:events,error:eventError} = await c.from("admin_accountability_events")
      .select("id,request_id,actor_id,event_type,details,created_at")
      .order("created_at",{ascending:false}).limit(150);
    if(eventError) throw eventError;
    const rows = events || [];
    const actorIds = [...new Set(rows.map((row:any)=>row.actor_id).filter(Boolean))];
    const requestIds = [...new Set(rows.map((row:any)=>row.request_id).filter(Boolean))];
    const [{data:actors,error:actorsError},{data:requestLabels,error:labelsError}] = await Promise.all([
      actorIds.length ? c.from("profiles").select("id,full_name").in("id",actorIds) : Promise.resolve({data:[],error:null} as any),
      requestIds.length ? c.from("project_requests").select("id,request_code,topic").in("id",requestIds) : Promise.resolve({data:[],error:null} as any)
    ]);
    if(actorsError) throw actorsError;
    if(labelsError) throw labelsError;
    const actorMap = new Map((actors||[]).map((p:any)=>[p.id,p.full_name||"Administrator"]));
    const requestMap = new Map((requestLabels||[]).map((p:any)=>[p.id,(p.request_code||p.id.slice(0,8))+" · "+p.topic]));
    setAccountabilityRows(rows.map((row:any)=>({...row,actor_name:actorMap.get(row.actor_id)||"System / unavailable",request_label:requestMap.get(row.request_id)||"Project request"})));
  },[]);

  const loadDetail = useCallback(async (project:Project) => {
    setSelected(project);
    setError("");
    const c = db();
    const [m,cm,d,institution] = await Promise.all([
      c.from("request_milestones").select("id,title,description,sort_order,status,due_date").eq("request_id",project.id).order("sort_order"),
      c.from("request_comments").select("id,author_id,body,is_internal,created_at").eq("request_id",project.id).order("created_at"),
      c.from("request_files").select("id,file_name,storage_path,file_size,is_student_visible,created_at").eq("request_id",project.id).order("created_at",{ascending:false}),
      project.institution_id ? c.from("institutions").select("name").eq("id",project.institution_id).maybeSingle() : Promise.resolve({data:null,error:null} as any)
    ]);
    const failure = m.error || cm.error || d.error || institution.error;
    if (failure) { setError(failure.message); return; }
    setMilestones((m.data || []) as Milestone[]);
    setComments((cm.data || []) as Comment[]);
    setDocuments((d.data || []) as DocumentRow[]);
    setSelectedInstitutionName(institution.data?.name || "");
  },[]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const c = db();
        const {data:{user:current},error:authError} = await c.auth.getUser();
        if (authError) throw authError;
        if (!current) { if(active) setLoading(false); return; }
        if (!active) return;
        setUser(current);
        const [{data:profile,error:profileError},{data:notificationData,error:notificationError}] = await Promise.all([
          c.from("profiles").select("role").eq("id",current.id).maybeSingle(),
          c.from("notifications").select("id,title,body,read_at,created_at").order("created_at",{ascending:false}).limit(8)
        ]);
        if (profileError) throw profileError;
        if (notificationError) throw notificationError;
        const {data:preferences,error:preferencesError} = await c.from("notification_preferences").select("in_app_enabled").eq("user_id",current.id).maybeSingle();
        if (preferencesError && !["42P01","PGRST205"].includes(preferencesError.code || "")) throw preferencesError;
        if (!active) return;
        setAlertsEnabled(preferences?.in_app_enabled ?? true);
        setRole(profile?.role || "student");
        if (profile?.role === "admin" || profile?.role === "staff") {
          const {data:team,error:teamError} = await c.from("profiles").select("id,full_name,role").in("role",["admin","staff"]).order("full_name");
          if (teamError) throw teamError;
          setStaff((team || []) as {id:string;full_name:string;role:string}[]);
          const {data:pending,error:pendingError} = await c.from("institutions").select("id,name,created_at").eq("review_status","pending").order("created_at",{ascending:true});
          if (pendingError) throw pendingError;
          setPendingInstitutions((pending || []) as PendingInstitution[]);
          await loadAccountability();
        }
        setNotices((notificationData || []) as Notice[]);
        await loadProjects();
      } catch (e) { if(active) setError(e instanceof Error ? e.message : "Unable to load your workspace."); }
      finally { if(active) setLoading(false); }
    };
    void init();
    return () => { active = false; };
  },[loadProjects,loadAccountability]);

  const visibleProjects = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    return projects.filter(project => {
      const matchesStatus = filter === "all" || project.status === filter;
      const matchesWorkload = workloadFilter === null || (workloadFilter === "__unassigned__" ? !project.assigned_to : project.assigned_to === workloadFilter);
      const matchesQuery = !query || [
        project.topic, project.request_code, project.request_type,
        project.guest_name, project.guest_phone
      ].some(value => String(value || "").toLocaleLowerCase().includes(query));
      return matchesStatus && matchesWorkload && matchesQuery;
    });
  },[projects,filter,searchQuery,workloadFilter]);
  const stats = useMemo(() => ({
    total: projects.length,
    active: projects.filter(p => !["completed","cancelled"].includes(p.status)).length,
    completed: projects.filter(p => p.status === "completed").length,
    attention: projects.filter(p => ["awaiting_student","revision"].includes(p.status)).length
  }),[projects]);
  const staffWorkload = useMemo(() => staff.map(person => {
    const assigned = projects.filter(project => project.assigned_to === person.id);
    const active = assigned.filter(project => !["completed","cancelled"].includes(project.status));
    const overdue = active.filter(project => project.deadline && new Date(project.deadline).getTime() < new Date().setHours(0,0,0,0));
    return {...person,total:assigned.length,active:active.length,overdue:overdue.length};
  }),[staff,projects]);
  const unassignedProjects = projects.filter(project => !project.assigned_to && !["completed","cancelled"].includes(project.status)).length;

  async function reviewInstitution(institution:PendingInstitution,decision:"approved"|"rejected") {
    setBusy(true); setError(""); setMessage("");
    try {
      const {error} = await db().rpc("review_projecthq_institution",{p_institution_id:institution.id,p_decision:decision});
      if(error) throw error;
      setPendingInstitutions(rows=>rows.filter(row=>row.id!==institution.id));
      setMessage(decision==="approved" ? institution.name+" is now approved and selectable." : institution.name+" was rejected and will not appear in the institution picker.");
    } catch(e) { setError(e instanceof Error ? e.message : "Could not review institution."); }
    finally { setBusy(false); }
  }

  async function changeStatus(project:Project,status:string) {
    setBusy(true); setError(""); setMessage("");
    try {
      const {error} = await db().from("project_requests").update({
        status, progress: status === "completed" ? 100 : project.progress
      }).eq("id",project.id);
      if(error) throw error;
      await loadProjects();
      if(admin) await loadAccountability();
      setSelected({...project,status,progress:status === "completed" ? 100 : project.progress});
      setMessage("Project status updated.");
    } catch(e) { setError(e instanceof Error ? e.message : "Could not update status."); }
    finally { setBusy(false); }
  }

  async function recordPaymentVerification() {
    if(!user || !paymentRequestId || !paymentReference.trim() || !paymentAmount || Number(paymentAmount)<=0) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const {error} = await db().from("payment_verifications").insert({request_id:paymentRequestId,payment_reference:paymentReference.trim(),amount:Number(paymentAmount),outcome:paymentOutcome,notes:paymentNotes.trim()||null,verified_by:user.id});
      if(error) throw error;
      await loadAccountability();
      setPaymentReference(""); setPaymentAmount(""); setPaymentNotes("");
      setMessage("Payment verification recorded in the shared administrator log.");
    } catch(e) { setError(e instanceof Error?e.message:"Could not record payment verification."); }
    finally { setBusy(false); }
  }

  async function assignProject(project:Project,assignedTo:string) {
    setBusy(true); setError(""); setMessage("");
    try {
      const {error} = await db().from("project_requests").update({assigned_to:assignedTo || null}).eq("id",project.id);
      if(error) throw error;
      const updated = {...project,assigned_to:assignedTo || null};
      setSelected(updated);
      await loadProjects();
      if(admin) await loadAccountability();
      setMessage("Project assignment updated.");
    } catch(e) { setError(e instanceof Error ? e.message : "Could not assign project."); }
    finally { setBusy(false); }
  }

  async function changeMilestone(milestone:Milestone,status:string) {
    setBusy(true); setError(""); setMessage("");
    try {
      const {error} = await db().from("request_milestones").update({
        status
      }).eq("id",milestone.id);
      if(error) throw error;
      if(selected) {
        await loadProjects();
        const {data:updated,error:refreshError} = await db().from("project_requests").select("*").eq("id",selected.id).single();
        if(refreshError) throw refreshError;
        await loadDetail(updated as Project);
      }
      setMessage("Milestone updated.");
    } catch(e) { setError(e instanceof Error ? e.message : "Could not update milestone."); }
    finally { setBusy(false); }
  }

  function beginMilestoneEdit(milestone:Milestone) {
    setEditingMilestoneId(milestone.id);
    setMilestoneTitle(milestone.title);
    setMilestoneDescription(milestone.description || "");
    setMilestoneDueDate(milestone.due_date || "");
  }

  function resetMilestoneForm() {
    setEditingMilestoneId(null); setMilestoneTitle(""); setMilestoneDescription(""); setMilestoneDueDate("");
  }

  async function saveMilestone() {
    if(!admin || !selected || !milestoneTitle.trim()) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const payload = {title:milestoneTitle.trim(),description:milestoneDescription.trim()||null,due_date:milestoneDueDate||null};
      const query = editingMilestoneId
        ? db().from("request_milestones").update(payload).eq("id",editingMilestoneId)
        : db().from("request_milestones").insert({...payload,request_id:selected.id,sort_order:Math.max(0,...milestones.map(m=>m.sort_order))+1,status:"pending"});
      const {error} = await query;
      if(error) throw error;
      await loadDetail(selected);
      resetMilestoneForm();
      setMessage(editingMilestoneId ? "Milestone details updated." : "Milestone added to the project plan.");
    } catch(e) { setError(e instanceof Error ? e.message : "Could not save milestone."); }
    finally { setBusy(false); }
  }

  async function moveMilestone(milestone:Milestone,direction:"up"|"down") {
    if(!admin || !selected || busy) return;
    const ordered = [...milestones].sort((a,b)=>a.sort_order-b.sort_order);
    const index = ordered.findIndex(item=>item.id===milestone.id);
    const neighbor = ordered[index + (direction==="up" ? -1 : 1)];
    if(index<0 || !neighbor) return;
    setBusy(true); setError(""); setMessage("");
    const c = db();
    const temporaryOrder = Math.max(0,...ordered.map(item=>item.sort_order))+1;
    try {
      const {error:firstError} = await c.from("request_milestones").update({sort_order:temporaryOrder}).eq("id",milestone.id);
      if(firstError) throw firstError;
      const {error:secondError} = await c.from("request_milestones").update({sort_order:milestone.sort_order}).eq("id",neighbor.id);
      if(secondError) {
        await c.from("request_milestones").update({sort_order:milestone.sort_order}).eq("id",milestone.id);
        throw secondError;
      }
      const {error:thirdError} = await c.from("request_milestones").update({sort_order:neighbor.sort_order}).eq("id",milestone.id);
      if(thirdError) {
        await c.from("request_milestones").update({sort_order:neighbor.sort_order}).eq("id",neighbor.id);
        await c.from("request_milestones").update({sort_order:milestone.sort_order}).eq("id",milestone.id);
        throw thirdError;
      }
      await loadDetail(selected);
      setMessage("Milestone order updated.");
    } catch(e) {
      setError(e instanceof Error ? e.message : "Could not reorder milestones.");
    } finally {
      setBusy(false);
    }
  }

  async function sendComment() {
    if(!selected || !comment.trim()) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const {error} = await db().from("request_comments").insert({request_id:selected.id,author_id:user?.id,body:comment.trim(),is_internal:admin && internalNote});
      if(error) throw error;
      setComment("");
      setInternalNote(false);
      await loadDetail(selected);
      setMessage("Feedback posted.");
    } catch(e) { setError(e instanceof Error ? e.message : "Could not post feedback."); }
    finally { setBusy(false); }
  }

  async function uploadDocument(file?:File) {
    if(!selected || !user || !file) return;
    setError(""); setMessage("");
    const allowed = ["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.ms-powerpoint","application/vnd.openxmlformats-officedocument.presentationml.presentation","image/png","image/jpeg","text/plain"];
    if(file.size > 20*1024*1024) { setError("Files must be 20 MB or smaller."); return; }
    if(!allowed.includes(file.type)) { setError("This file type is not supported."); return; }
    setBusy(true);
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
    const path = selected.id+"/"+Date.now()+"-"+safeName;
    try {
      const c = db();
      const {error:uploadError} = await c.storage.from("projecthq-files").upload(path,file,{upsert:false,contentType:file.type});
      if(uploadError) throw uploadError;
      const {error:rowError} = await c.from("request_files").insert({
        request_id:selected.id,uploaded_by:user.id,file_name:file.name,storage_path:path,content_type:file.type,file_size:file.size,is_student_visible:true
      });
      if(rowError) { await c.storage.from("projecthq-files").remove([path]); throw rowError; }
      await loadDetail(selected);
      setMessage("Document uploaded securely.");
    } catch(e) { setError(e instanceof Error ? e.message : "Document upload failed."); }
    finally { setBusy(false); }
  }

  async function downloadDocument(doc:DocumentRow) {
    setError("");
    const {data,error} = await db().storage.from("projecthq-files").createSignedUrl(doc.storage_path,60);
    if(error) { setError(error.message); return; }
    window.open(data.signedUrl,"_blank","noopener,noreferrer");
  }

  async function publishAnnouncement() {
    if(!user || !admin || !announcementTitle.trim() || !announcementBody.trim()) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const {error} = await db().from("admin_announcements").insert({author_id:user.id,title:announcementTitle.trim(),body:announcementBody.trim(),audience:announcementAudience});
      if(error) throw error;
      setAnnouncementTitle(""); setAnnouncementBody("");
      const {data,error:refreshError} = await db().from("notifications").select("id,title,body,read_at,created_at").order("created_at",{ascending:false}).limit(12);
      if(refreshError) throw refreshError;
      setNotices((data||[]) as Notice[]);
      setMessage("Notice published. It has been added to recipients’ notification centres and email queues.");
    } catch(e) { setError(e instanceof Error ? e.message : "Could not publish notice."); }
    finally { setBusy(false); }
  }

  async function toggleInAppAlerts(enabled:boolean) {
    if(!user) return;
    setAlertsEnabled(enabled);
    const {error} = await db().from("notification_preferences").upsert({user_id:user.id,in_app_enabled:enabled,updated_at:new Date().toISOString()},{onConflict:"user_id"});
    if(error) { setAlertsEnabled(!enabled); setError(error.message); }
  }

  async function markRead(notice:Notice) {
    if(notice.read_at) return;
    const {error} = await db().from("notifications").update({read_at:new Date().toISOString()}).eq("id",notice.id);
    if(error) {setError(error.message);return;}
    setNotices(old=>old.map(n=>n.id===notice.id?{...n,read_at:new Date().toISOString()}:n));
  }

  async function signOut() { await db().auth.signOut(); window.location.assign("/"); }

  if(loading) return <main className="shell"><div className="card" style={{marginTop:70}}>Loading your ProjectHQ workspace…</div></main>;
  if(!user) return <main className="shell"><header className="nav"><Link className="brand" href="/">Project<span>HQ</span></Link></header><section className="card" style={{maxWidth:560,margin:"70px auto"}}><div className="eyebrow">Secure workspace</div><h1>Sign in to continue</h1><p className="muted">Your projects, feedback and documents are available after signing in.</p><Link className="btn" href="/?signin=1">Go to sign in</Link></section></main>;

  return <main className="shell">
    <header className="nav"><Link className="brand" href="/">Project<span>HQ</span></Link><nav className="navlinks"><Link className="btn ghost hideMobile" href="/guides">Student guides</Link><div className="notification-nav"><button className="notification-bell" aria-label="Open notifications" aria-expanded={notificationMenuOpen} onClick={()=>setNotificationMenuOpen(v=>!v)}>🔔{alertsEnabled&&notices.filter(n=>!n.read_at).length>0&&<span className="notification-count">{notices.filter(n=>!n.read_at).length}</span>}</button>{notificationMenuOpen&&<div className="notification-popover"><div className="notification-popover-head"><b>Notifications</b><span className="muted">{notices.filter(n=>!n.read_at).length} unread</span></div><label className="notification-toggle"><input type="checkbox" checked={alertsEnabled} onChange={e=>void toggleInAppAlerts(e.target.checked)}/> Enable optional in-app alerts</label><p className="notification-email-note">Email updates for registered accounts remain on, including project activity, deadlines, feedback and notices.</p>{notices.length===0?<p className="muted">You’re all caught up.</p>:notices.slice(0,6).map(n=><button key={n.id} className={"notification-pop-item "+(!n.read_at?"unread":"")} onClick={()=>void markRead(n)}><b>{n.title}</b><span>{n.body}</span><small>{date(n.created_at)} · {n.read_at?"Read":"Mark read"}</small></button>)}<button className="notification-view-all" onClick={()=>{setNotificationMenuOpen(false);document.getElementById("notification-center")?.scrollIntoView({behavior:"smooth"});}}>View all notifications</button></div>}</div><span className="muted hideMobile">{user.email}</span><button className="btn ghost" onClick={signOut}>Sign out</button></nav></header>
    {error && <div className="error" role="alert">{error}</div>}
    {message && <div className="success" role="status">{message}</div>}
    <section className="section">
      <div className="sectionHead"><div><div className="eyebrow">{admin ? "Team workspace" : "Student workspace"}</div><h1>{admin ? "Project operations" : "Your academic workspace"}</h1><p className="muted">{admin ? "Review submissions, move projects forward and support students." : "Follow your project, share documents and keep feedback in one place."}</p></div><Link className="btn" href="/">+ New request</Link></div>
      <div className="workspace-stats">
        <div className="workspace-stat"><span>Total projects</span><b>{stats.total}</b></div>
        <div className="workspace-stat"><span>Active</span><b>{stats.active}</b></div>
        <div className="workspace-stat"><span>Completed</span><b>{stats.completed}</b></div>
        <div className="workspace-stat"><span>Needs attention</span><b>{stats.attention}</b></div>
      </div>
    </section>
    {admin && <section className="section"><div className="card"><div className="sectionHead"><div><div className="eyebrow">Team capacity</div><h2>Staff workload</h2><p className="muted">Active assignments and overdue projects across the team.</p></div><button type="button" className={"pill workload-unassigned "+(workloadFilter==="__unassigned__"?"active":"")} onClick={()=>setWorkloadFilter(current=>current==="__unassigned__"?null:"__unassigned__")} aria-pressed={workloadFilter==="__unassigned__"}>{unassignedProjects} unassigned</button></div>{workloadFilter!==null&&<p className="muted workload-filter-note">Showing {workloadFilter==="__unassigned__"?"unassigned projects":staff.find(person=>person.id===workloadFilter)?.full_name||"selected staff member"} · <button className="inline-clear" onClick={()=>setWorkloadFilter(null)}>Clear filter</button></p>}{staffWorkload.length===0?<p className="muted">No staff members are available.</p>:<div className="staff-workload-grid">{staffWorkload.map(person=><button type="button" className={"staff-workload-card "+(workloadFilter===person.id?"active":"")} key={person.id} onClick={()=>setWorkloadFilter(current=>current===person.id?null:person.id)} aria-pressed={workloadFilter===person.id}><div><b>{person.full_name || "Team member"}</b><small className="muted">{person.role}</small></div><div className="staff-workload-metrics"><span><b>{person.active}</b><small>Active</small></span><span><b>{person.total}</b><small>Total</small></span><span><b>{person.overdue}</b><small>Overdue</small></span></div></button>)}</div>}</div></section>}
    {admin && <section className="section"><div className="card"><div className="eyebrow">Institution moderation</div><h2>Pending institution requests</h2><p className="muted">New institution names entered by students remain hidden from the public picker until an administrator approves them.</p>{pendingInstitutions.length===0?<p className="muted">No institutions are waiting for review.</p>:<div className="document-list">{pendingInstitutions.map(institution=><article className="document-row" key={institution.id}><div><b>{institution.name}</b><small className="muted">Submitted {date(institution.created_at)}</small></div><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button className="btn" disabled={busy} onClick={()=>void reviewInstitution(institution,"approved")}>Approve</button><button className="btn ghost" disabled={busy} onClick={()=>void reviewInstitution(institution,"rejected")}>Reject</button></div></article>)}</div>}</div></section>}
    {admin && <section className="section"><div className="card"><div className="eyebrow">Shared administrator records</div><h2>Accountability log</h2><p className="muted">A shared, read-only history of project request ownership, acceptance and payment verification across all administrators.</p><div className="formgrid" style={{marginTop:16}}><div className="field"><label>Project request</label><select value={paymentRequestId} onChange={e=>setPaymentRequestId(e.target.value)}><option value="">Choose a request</option>{projects.map(p=><option key={p.id} value={p.id}>{p.request_code||p.id.slice(0,8)} · {p.topic}</option>)}</select></div><div className="field"><label>Payment reference</label><input value={paymentReference} onChange={e=>setPaymentReference(e.target.value)} maxLength={180} placeholder="Bank transfer / receipt reference"/></div><div className="field"><label>Amount (NGN)</label><input type="number" min="1" step="0.01" value={paymentAmount} onChange={e=>setPaymentAmount(e.target.value)} placeholder="e.g. 50000"/></div><div className="field"><label>Verification outcome</label><select value={paymentOutcome} onChange={e=>setPaymentOutcome(e.target.value)}><option value="verified">Verified</option><option value="rejected">Rejected</option></select></div><div className="field full"><label>Verification notes (optional)</label><textarea value={paymentNotes} onChange={e=>setPaymentNotes(e.target.value)} maxLength={1500} placeholder="Add a short reason or reconciliation note."/></div><div className="field full"><button className="btn" disabled={busy||!paymentRequestId||!paymentReference.trim()||!paymentAmount||Number(paymentAmount)<=0} onClick={()=>void recordPaymentVerification()}>Record payment verification</button><small className="muted">Records the signed-in administrator and timestamp. Entries cannot be edited or deleted.</small></div></div><div className="divider" style={{margin:"22px 0"}}/><h3>Shared activity history</h3>{accountabilityRows.length===0?<p className="muted">No administrator activity has been recorded yet. New request assignments, acceptances, status changes and payment verification decisions will appear here.</p>:<div className="document-list">{accountabilityRows.map(row=><article className="document-row" key={row.id}><div><b>{row.event_type==="request_accepted"?"Request accepted":row.event_type==="request_assigned"?"Request assigned":row.event_type==="request_unassigned"?"Request unassigned":row.event_type==="request_status_changed"?"Request status changed":row.event_type==="payment_verified"?"Payment verified":row.event_type==="payment_rejected"?"Payment rejected":row.event_type.replaceAll("_"," ")}</b><small className="muted">{row.request_label} · By {row.actor_name}</small><small className="muted">{new Date(row.created_at).toLocaleString("en-NG")}</small>{row.details?.payment_reference&&<small className="muted">Ref: {row.details.payment_reference} · {money(Number(row.details.amount||0))}</small>}{row.details?.previous_assignee!==undefined&&<small className="muted">Assignment: {row.details.previous_assignee||"Unassigned"} → {row.details.new_assignee||"Unassigned"}</small>}{row.details?.previous_status&&<small className="muted">Status: {row.details.previous_status} → {row.details.new_status}</small>}{row.details?.notes&&<small className="muted">Note: {row.details.notes}</small>}</div></article>)}</div>}</div></section>}
    {admin && <section className="section"><div className="card"><div className="eyebrow">Admin communications</div><h2>Publish a student notice</h2><p className="muted">Notices are delivered to the selected audience through their notification centre and registered-account email queue.</p><div className="formgrid"><div className="field"><label>Notice title</label><input value={announcementTitle} onChange={e=>setAnnouncementTitle(e.target.value)} maxLength={160} placeholder="e.g. Project submission update"/></div><div className="field"><label>Audience</label><select value={announcementAudience} onChange={e=>setAnnouncementAudience(e.target.value)}><option value="all">Everyone</option><option value="students">Students only</option><option value="admins">Admins and staff only</option></select></div><div className="field full"><label>Notice message</label><textarea value={announcementBody} onChange={e=>setAnnouncementBody(e.target.value)} maxLength={5000} placeholder="Write a clear update, deadline notice or important announcement…"/></div><div className="field full"><button className="btn" disabled={busy||!announcementTitle.trim()||!announcementBody.trim()} onClick={()=>void publishAnnouncement()}>Publish notice</button></div></div></div></section>}
    <div className="workspace-layout">
      <section className="card workspace-list">
        <div className="sectionHead"><div><h2>{admin ? "All submissions" : "My projects"}</h2><p className="muted">{visibleProjects.length} shown</p></div><div className="project-list-controls"><input aria-label="Search projects" type="search" value={searchQuery} onChange={e=>setSearchQuery(e.target.value)} placeholder={admin ? "Search topic, reference, name or phone" : "Search topic or reference"} /><select aria-label="Filter projects" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All statuses</option>{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div></div>
        {visibleProjects.length === 0 ? <div className="empty-state"><b>No projects found</b><p className="muted">When you submit a request, it will appear here.</p><Link href="/" className="btn">Submit a request</Link></div> : visibleProjects.map(project=><button key={project.id} className={"project-list-item "+(selected?.id===project.id?"selected":"")} onClick={()=>void loadDetail(project)}>
          <div className="project-list-top"><b>{project.topic}</b><span className="pill">{statuses[project.status] || project.status}</span></div>
          <p className="muted">{project.request_code || project.id.slice(0,8)} · {project.request_type} · {date(project.created_at)}</p>
          {admin && <p className="muted">{project.guest_name || "Registered student"} {project.guest_phone ? "· "+project.guest_phone : ""}</p>}
          <div className="progress"><span style={{width:Math.max(0,Math.min(100,project.progress||0))+"%"}}/></div>
          <div className="project-list-bottom"><small>{project.progress||0}% progress</small><b>{money(project.quoted_amount)}</b></div>
        </button>)}
      </section>
      <section className="workspace-detail">
        {!selected ? <div className="card empty-state"><div className="eyebrow">Project details</div><h2>Select a project</h2><p className="muted">Choose a project from the list to view milestones, feedback and shared files.</p></div> : <>
          <div className="card">
            <div className="eyebrow">{selected.request_code || "Project request"}</div><h2>{selected.topic}</h2>
            <div className="detail-meta"><span>{selected.request_type}</span><span>Submitted {date(selected.created_at)}</span>{selected.deadline&&<span>Due {date(selected.deadline)}</span>}</div>
            <div className="progress"><span style={{width:Math.max(0,Math.min(100,selected.progress||0))+"%"}}/></div>
            <div className="project-list-bottom"><small>{selected.progress||0}% complete</small><b>{money(selected.quoted_amount)}</b></div>
            <div className="project-brief-grid">
              <div><small>Institution</small><b>{selectedInstitutionName || "Not specified"}</b></div>
              <div><small>Department</small><b>{selected.department_name || "Not specified"}</b></div>
              <div><small>Support requested</small><b>{selected.support_scope === "chapter" ? "Chapter-based support" : selected.support_scope || "Not specified"}</b></div>
              <div><small>Chapters</small><b>{selected.chapters?.length ? selected.chapters.join(", ") : "Not specified"}</b></div>
              <div><small>Implementation</small><b>{selected.implementation_required ? "Required" : "Not requested"}</b></div>
              <div><small>PowerPoint</small><b>{selected.powerpoint_required ? "Required" : "Not requested"}</b></div>
              <div><small>Formatting review</small><b>{selected.formatting_review_required ? "Required" : "Not requested"}</b></div>
            </div>
            {selected.instructions?.trim() && <div className="project-instructions"><b>Client instructions</b><p>{selected.instructions}</p></div>}
            {admin && (selected.guest_name || selected.guest_phone || selected.guest_email) && <div className="requester-contact"><div><small>Guest client</small><b>{selected.guest_name || "Name not provided"}</b></div><div>{selected.guest_phone && <a href={"https://wa.me/"+selected.guest_phone.replace(/[^0-9]/g,"")} target="_blank" rel="noreferrer">WhatsApp: {selected.guest_phone}</a>}{selected.guest_email && <a href={"mailto:"+selected.guest_email}>Email: {selected.guest_email}</a>}</div></div>}
            {admin && <div className="formgrid" style={{marginTop:18}}>
              <div className="field"><label>Project status</label><select disabled={busy} value={selected.status} onChange={e=>void changeStatus(selected,e.target.value)}>{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
              <div className="field"><label>Assigned staff member</label><select disabled={busy} value={selected.assigned_to || ""} onChange={e=>void assignProject(selected,e.target.value)}><option value="">Unassigned</option>{staff.map(person=><option key={person.id} value={person.id}>{person.full_name || person.id.slice(0,8)} · {person.role}</option>)}</select></div>
            </div>}
          </div>
          <div className="card">
            <div className="sectionHead"><div><h2>Milestones</h2><p className="muted">A clear path through the work.</p></div><span className="pill">{milestones.filter(m=>["approved","completed"].includes(m.status)).length}/{milestones.length} done</span></div>
            {admin && <div className="milestone-editor"><b>{editingMilestoneId ? "Edit milestone" : "Add a milestone"}</b><div className="formgrid"><div className="field"><label>Milestone title</label><input value={milestoneTitle} onChange={e=>setMilestoneTitle(e.target.value)} maxLength={140} placeholder="e.g. Research proposal review"/></div><div className="field"><label>Due date</label><input type="date" value={milestoneDueDate} onChange={e=>setMilestoneDueDate(e.target.value)}/></div><div className="field full"><label>Description (optional)</label><textarea value={milestoneDescription} onChange={e=>setMilestoneDescription(e.target.value)} maxLength={1200} placeholder="Describe the expected outcome or hand-off."/></div><div className="field full"><div className="milestone-editor-actions"><button className="btn" disabled={busy||!milestoneTitle.trim()} onClick={()=>void saveMilestone()}>{editingMilestoneId?"Save changes":"Add milestone"}</button>{editingMilestoneId&&<button className="btn ghost" disabled={busy} onClick={resetMilestoneForm}>Cancel edit</button>}</div></div></div></div>}
            {milestones.length===0?<p className="muted">Milestones will appear when the project plan is created.</p>:<div className="milestone-list">{milestones.map((m,index)=><div className="milestone" key={m.id}><div className="milestone-marker">{["approved","completed"].includes(m.status)?"✓":index+1}</div><div className="milestone-copy"><b>{m.title}</b><p className="muted">{m.description}</p>{m.due_date&&<small className="muted">Due {date(m.due_date)}</small>}</div>{admin?<div className="milestone-controls"><div className="milestone-reorder"><button type="button" className="btn ghost" aria-label={"Move "+m.title+" up"} title="Move up" disabled={busy||index===0} onClick={()=>void moveMilestone(m,"up")}>↑</button><button type="button" className="btn ghost" aria-label={"Move "+m.title+" down"} title="Move down" disabled={busy||index===milestones.length-1} onClick={()=>void moveMilestone(m,"down")}>↓</button></div><select disabled={busy} aria-label={"Status for "+m.title} value={m.status} onChange={e=>void changeMilestone(m,e.target.value)}>{Object.entries(milestoneStatuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><button className="btn ghost" disabled={busy} onClick={()=>beginMilestoneEdit(m)}>Edit</button></div>:<span className="pill">{milestoneStatuses[m.status]||m.status}</span>}</div>)}</div>}
          </div>
          <div className="card">
            <div className="sectionHead"><div><h2>Files and deliverables</h2><p className="muted">Private project documents · 20 MB maximum per file</p></div><label className={"btn "+(busy?"disabled":"")}>Upload file<input type="file" hidden disabled={busy} accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.txt" onChange={e=>{void uploadDocument(e.target.files?.[0]);e.currentTarget.value="";}}/></label></div>
            {documents.length===0?<p className="muted">No files have been shared yet.</p>:<div className="document-list">{documents.map(doc=><div className="document-row" key={doc.id}><div><b>{doc.file_name}</b><small className="muted">{fileSize((doc.file_size || 0))} · {date(doc.created_at)}</small></div><button className="btn ghost" onClick={()=>void downloadDocument(doc)}>Download</button></div>)}</div>}
          </div>
          <div className="card">
            <div className="sectionHead"><div><h2>Feedback and discussion</h2><p className="muted">Keep project communication in one place.</p></div></div>
            <div className="comment-list">{comments.length===0?<p className="muted">No feedback yet. Start the conversation below.</p>:comments.map(c=><article className="comment" key={c.id}><div className="comment-meta"><b>{c.author_id===user.id?"You":"ProjectHQ team / student"}</b><small className="muted">{date(c.created_at)}</small></div><p>{c.body}</p>{admin && c.is_internal && <small className="pill">Internal note</small>}</article>)}</div>
            <div className="field" style={{marginTop:14}}><label htmlFor="project-comment">Add a message</label>{admin && <label className="check"><input type="checkbox" checked={internalNote} onChange={e=>setInternalNote(e.target.checked)}/>Internal team note (hidden from student)</label>}<textarea id="project-comment" value={comment} onChange={e=>setComment(e.target.value)} maxLength={5000} placeholder="Ask a question, share an update or respond to feedback…"/><div className="comment-actions"><small className="muted">{comment.length}/5000</small><button className="btn" disabled={busy||!comment.trim()} onClick={()=>void sendComment()}>Post message</button></div></div>
          </div>
        </>}
      </section>
    </div>
    <section className="section" id="notification-center"><div className="sectionHead"><div><div className="eyebrow">Updates</div><h2>Notification centre</h2></div></div><div className="notification-list">{notices.length===0?<p className="muted">No notifications yet.</p>:notices.map(n=><button className={"notification "+(!n.read_at?"unread":"")} key={n.id} onClick={()=>void markRead(n)}><b>{n.title}</b><span>{n.body}</span><small className="muted">{date(n.created_at)} · {n.read_at?"Read":"Mark as read"}</small></button>)}</div></section>
    <footer className="foot"><span>© {new Date().getFullYear()} ProjectHQ</span><span>Students remain the authors of their assessed work.</span></footer>
  </main>;
}
