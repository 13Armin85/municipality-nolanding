import { useCallback, useEffect, useId, useRef, useState } from "react";
import { PaginationControls } from "../../components/PaginationControls";
import { AnimatePresence, motion } from "motion/react";
import {
  CheckCircle2,
  ChevronDown,
  Edit3,
  Filter,
  KeyRound,
  Loader2,
  Power,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  changeAdminUserPassword,
  changeAdminUserStatus,
  createAdminUser,
  deleteAdminUser,
  fetchAdminRoles,
  fetchAdminUsers,
  getAdminRoleLabel,
  toAdminUserFilters,
  updateAdminUser,
} from "../../data/adminUsers";
import {
  AddUserModal,
  ChangePasswordModal,
  DeleteConfirmModal,
  EditUserModal,
} from "./AdminModals";

const statusStyles = {
  active: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  inactive: "bg-muted text-muted-foreground border-border",
};

const roleStyle = "bg-blue-500/10 text-blue-600 border-blue-500/20";

const emptyUserFilters = {
  name: "",
  family: "",
  userName: "",
  nationalCode: "",
  phoneNumber: "",
  isActive: "",
};

const userFilterFields = [
  { name: "name", label: "نام" },
  { name: "family", label: "نام خانوادگی" },
  { name: "userName", label: "نام کاربری", dir: "ltr" },
  { name: "nationalCode", label: "کد ملی", dir: "ltr", inputMode: "numeric" },
  { name: "phoneNumber", label: "شماره تماس", dir: "ltr", inputMode: "tel" },
];

const filterInputClass = "min-h-11 w-full rounded-lg border border-border/70 bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/10";

function fullName(user) {
  return `${user.name || ""} ${user.family || ""}`.trim() || "بدون نام";
}

function UserCard({
  user,
  onChangePassword,
  onDelete,
  onEdit,
  onToggleStatus,
  statusLoading,
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="space-y-3 rounded-lg border border-border/60 bg-card p-4"
    >
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
            {(user.name || user.family || "ک")[0]}
          </div>
          <div className="min-w-0">
            <p className="break-words text-sm font-semibold text-foreground">
              {fullName(user)}
            </p>
            <p className="font-mono text-xs text-muted-foreground" dir="ltr">
              {user.phoneNumber || "-"}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-label="تغییر رمز عبور"
            title="تغییر رمز عبور"
            onClick={() => onChangePassword(user)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground transition-all hover:border-amber-500/50 hover:bg-amber-500/5 hover:text-amber-600"
          >
            <KeyRound className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={statusLoading}
            aria-label={user.isActive ? "غیرفعال کردن کاربر" : "فعال کردن کاربر"}
            title={user.isActive ? "غیرفعال کردن کاربر" : "فعال کردن کاربر"}
            onClick={() => onToggleStatus(user)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground transition-all hover:border-primary/50 hover:bg-primary/5 hover:text-primary disabled:opacity-50"
          >
            {statusLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Power className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            aria-label="ویرایش کاربر"
            title="ویرایش کاربر"
            onClick={() => onEdit(user)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground transition-all hover:border-primary/50 hover:bg-primary/5 hover:text-primary"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="حذف کاربر"
            title="حذف کاربر"
            onClick={() => onDelete(user)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground transition-all hover:border-destructive/50 hover:bg-destructive/5 hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <dl className="grid min-w-0 grid-cols-1 gap-2 text-xs sm:grid-cols-2">
        {[
          ["نام کاربری", user.userName],
          ["کد ملی", user.nationalCode],
        ].map(([label, value]) => (
          <div key={label} className="flex min-w-0 flex-wrap justify-between gap-2 rounded-lg bg-muted/40 p-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-all font-mono" dir="ltr">{value || "-"}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-start gap-2">
        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${roleStyle}`}>
          {getAdminRoleLabel(user.roleName) || "بدون نقش"}
        </span>
        <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${user.isActive ? statusStyles.active : statusStyles.inactive}`}>
          {user.isActive ? (
            <CheckCircle2 className="h-3 w-3 shrink-0" />
          ) : (
            <XCircle className="h-3 w-3 shrink-0" />
          )}
          {user.isActive ? "فعال" : "غیرفعال"}
        </span>
      </div>
    </motion.div>
  );
}

export function UserManagement() {
  const [users, setUsers] = useState([]);
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const filterPanelId = useId();
  const [filterForm, setFilterForm] = useState(emptyUserFilters);
  const [paging, setPaging] = useState({ pageNumber: 1, pageSize: 10 });
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(null);
  const requestId = useRef(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [roles, setRoles] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [rolesError, setRolesError] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [deleteUser, setDeleteUser] = useState(null);
  const [passwordUser, setPasswordUser] = useState(null);
  const [statusLoadingId, setStatusLoadingId] = useState(null);

  const loadUsers = useCallback(async (signal) => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError("");
    setUsers([]);
    setPage(null);
    try {
      const result = await fetchAdminUsers({ ...paging, ...filters }, signal);
      if (signal?.aborted || currentRequest !== requestId.current) return;
      if (result.totalPages !== null && result.pageNumber > Math.max(1, result.totalPages)) {
        setPaging({ pageNumber: Math.max(1, result.totalPages), pageSize: result.pageSize });
        return;
      }
      setUsers(result.items);
      setPage(result);
    } catch (requestError) {
      if (signal?.aborted || currentRequest !== requestId.current) return;
      if (requestError.name !== "AbortError") {
        setError(requestError.message || "دریافت فهرست کاربران انجام نشد.");
      }
    } finally {
      if (!signal?.aborted && currentRequest === requestId.current) setLoading(false);
    }
  }, [paging, filters]);

  const handleApplyFilters = (event) => {
    event.preventDefault();
    setFilters(toAdminUserFilters(filterForm));
    setPaging(current => ({ ...current, pageNumber: 1 }));
  };

  const handleResetFilters = () => {
    setFilterForm(emptyUserFilters);
    setFilters({});
    setPaging(current => ({ ...current, pageNumber: 1 }));
  };

  const loadRoles = useCallback(async (signal) => {
    setRolesLoading(true);
    setRolesError("");
    try {
      setRoles(await fetchAdminRoles(signal));
    } catch (requestError) {
      if (requestError.name !== "AbortError") {
        setRolesError(requestError.message || "دریافت نقش‌ها انجام نشد.");
      }
    } finally {
      if (!signal?.aborted) setRolesLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadUsers(controller.signal);
    return () => controller.abort();
  }, [loadUsers]);

  useEffect(() => {
    const controller = new AbortController();
    void loadRoles(controller.signal);
    return () => controller.abort();
  }, [loadRoles]);

  const handleAdd = async (newUser) => {
    await createAdminUser(newUser);
    await loadUsers();
    setShowAddModal(false);
  };

  const handleSave = async (updatedUser) => {
    await updateAdminUser(updatedUser);
    await loadUsers();
    setEditUser(null);
  };

  const handleDelete = async () => {
    await deleteAdminUser(deleteUser.id);
    if (users.length === 1 && paging.pageNumber > 1) {
      setPaging(current => ({ ...current, pageNumber: current.pageNumber - 1 }));
    } else {
      await loadUsers();
    }
    setDeleteUser(null);
  };

  const handlePasswordChange = async (input) => {
    await changeAdminUserPassword(input);
    setPasswordUser(null);
  };

  const handleToggleStatus = async (user) => {
    setStatusLoadingId(user.id);
    setError("");
    try {
      await changeAdminUserStatus(user);
      await loadUsers();
    } catch (requestError) {
      setError(requestError.message || "تغییر وضعیت کاربر انجام نشد.");
    } finally {
      setStatusLoadingId(null);
    }
  };

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-foreground sm:text-xl">
            مدیریت کاربران
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
            {page?.totalCount == null ? `${users.length.toLocaleString("fa-IR")} کاربر در این صفحه` : `${page.totalCount.toLocaleString("fa-IR")} کاربر`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex w-fit items-center gap-2 self-start rounded-lg bg-gradient-to-l from-primary to-secondary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition-all active:scale-[0.98] sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          افزودن کاربر
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => setIsFiltersOpen(current => !current)} aria-expanded={isFiltersOpen} aria-controls={filterPanelId} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border/70 bg-card px-4 text-sm font-semibold text-foreground hover:bg-muted">
            <Filter className="h-4 w-4 text-primary" aria-hidden="true" />
            فیلتر کاربران
            {Object.keys(filters).length > 0 && <span className="rounded-md bg-primary/10 px-2 py-0.5 text-primary">{Object.keys(filters).length.toLocaleString("fa-IR")}</span>}
            <ChevronDown className={`h-4 w-4 transition-transform ${isFiltersOpen ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => void loadUsers()}
            disabled={loading}
            aria-label="به‌روزرسانی فهرست"
            title="به‌روزرسانی فهرست"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border/70 text-muted-foreground hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
      </div>
      <form id={filterPanelId} hidden={!isFiltersOpen} onSubmit={handleApplyFilters} autoComplete="off" aria-label="فیلتر کاربران" className="rounded-xl border border-border/70 bg-card p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {userFilterFields.map(field => (
            <label key={field.name} className="min-w-0 space-y-2 text-sm text-muted-foreground">
              <span className="block">{field.label}</span>
              <input
                type="text"
                name={field.name}
                dir={field.dir}
                inputMode={field.inputMode}
                value={filterForm[field.name]}
                onChange={event => setFilterForm(current => ({ ...current, [field.name]: event.target.value }))}
                className={filterInputClass}
              />
            </label>
          ))}
          <label className="min-w-0 space-y-2 text-sm text-muted-foreground">
            <span className="block">وضعیت کاربر</span>
            <select name="isActive" value={filterForm.isActive} onChange={event => setFilterForm(current => ({ ...current, isActive: event.target.value }))} className={filterInputClass}>
              <option value="">همه وضعیت‌ها</option>
              <option value="true">فعال</option>
              <option value="false">غیرفعال</option>
            </select>
          </label>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border/70 pt-4">
          <button type="submit" disabled={loading} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
            <Search className="h-4 w-4" aria-hidden="true" />
            اعمال فیلتر
          </button>
          <button type="button" onClick={handleResetFilters} disabled={Object.values(filterForm).every(value => value === "") && Object.keys(filters).length === 0} className="min-h-11 rounded-lg border border-border/70 px-4 text-sm font-medium text-muted-foreground hover:bg-muted disabled:opacity-50">
            پاک کردن فیلترها
          </button>
        </div>
      </form>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <span>{error}</span>
          <button type="button" onClick={() => void loadUsers()} className="font-semibold">
            تلاش مجدد
          </button>
        </div>
      )}

      {loading && users.length === 0 ? (
        <div className="flex min-h-48 items-center justify-center gap-2 rounded-lg border border-border/70 bg-card text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          در حال دریافت کاربران...
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-lg border border-border/70 bg-card shadow-sm xl:block">
            <div className="responsive-table-shell" role="region" aria-label="فهرست کاربران" tabIndex={0}>
              <table className="w-full table-fixed text-sm [&_td]:px-2 [&_td]:py-3 [&_td]:align-middle">
                <colgroup>
                  <col className="w-[22%]" />
                  <col className="w-[14%]" />
                  <col className="w-28" />
                  <col className="w-[7.5rem]" />
                  <col />
                  <col className="w-[6.25rem]" />
                  <col className="w-[10.25rem]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-border/70 bg-muted/40">
                    {["نام کاربر", "نام کاربری", "کد ملی", "شماره تماس", "نقش", "وضعیت", "عملیات"].map((header) => (
                      <th key={header} className="px-2 py-3 text-right text-xs font-semibold text-muted-foreground">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence>
                    {users.map((user, index) => (
                      <motion.tr
                        key={user.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ delay: index * 0.02 }}
                        className="border-b border-border/40 transition-colors last:border-0 hover:bg-muted/30"
                      >
                        <td>
                          <div className="flex min-w-0 items-center gap-2">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                              {(user.name || user.family || "ک")[0]}
                            </div>
                            <span className="min-w-0 [overflow-wrap:anywhere] font-medium leading-6 text-foreground">
                              {fullName(user)}
                            </span>
                          </div>
                        </td>
                        {[user.userName, user.nationalCode, user.phoneNumber].map((value, valueIndex) => (
                          <td key={valueIndex} className="text-right font-mono text-xs leading-5 text-muted-foreground" dir="ltr">
                            {value || "-"}
                          </td>
                        ))}
                        <td>
                          <span className={`inline-flex max-w-full items-center [overflow-wrap:anywhere] rounded-full border px-2 py-0.5 text-xs font-medium leading-5 ${roleStyle}`}>
                            {getAdminRoleLabel(user.roleName) || "بدون نقش"}
                          </span>
                        </td>
                        <td>
                          <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${user.isActive ? statusStyles.active : statusStyles.inactive}`}>
                            {user.isActive ? <CheckCircle2 className="h-3 w-3 shrink-0" /> : <XCircle className="h-3 w-3 shrink-0" />}
                            {user.isActive ? "فعال" : "غیرفعال"}
                          </span>
                        </td>
                        <td>
                          <div className="flex items-center gap-1.5 [&>button]:shrink-0">
                            <button type="button" onClick={() => setPasswordUser(user)} aria-label="تغییر رمز عبور" title="تغییر رمز عبور" className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground hover:border-amber-500/50 hover:bg-amber-500/5 hover:text-amber-600">
                              <KeyRound className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" disabled={statusLoadingId === user.id} onClick={() => void handleToggleStatus(user)} aria-label={user.isActive ? "غیرفعال کردن کاربر" : "فعال کردن کاربر"} title={user.isActive ? "غیرفعال کردن کاربر" : "فعال کردن کاربر"} className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground hover:border-primary/50 hover:bg-primary/5 hover:text-primary disabled:opacity-50">
                              {statusLoadingId === user.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Power className="h-3.5 w-3.5" />}
                            </button>
                            <button type="button" onClick={() => setEditUser(user)} aria-label="ویرایش کاربر" title="ویرایش کاربر" className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground hover:border-primary/50 hover:bg-primary/5 hover:text-primary">
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => setDeleteUser(user)} aria-label="حذف کاربر" title="حذف کاربر" className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground hover:border-destructive/50 hover:bg-destructive/5 hover:text-destructive">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-3 xl:hidden">
            <AnimatePresence>
              {users.map((user) => (
                <UserCard
                  key={user.id}
                  user={user}
                  onChangePassword={setPasswordUser}
                  onDelete={setDeleteUser}
                  onEdit={setEditUser}
                  onToggleStatus={(selectedUser) => void handleToggleStatus(selectedUser)}
                  statusLoading={statusLoadingId === user.id}
                />
              ))}
            </AnimatePresence>
          </div>

          {users.length === 0 && !error && (
            <div className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
              کاربری مطابق جستجوی شما پیدا نشد.
            </div>
          )}
        </>
      )}

      <PaginationControls
        pageNumber={page?.pageNumber ?? paging.pageNumber}
        pageSize={page?.pageSize ?? paging.pageSize}
        totalCount={page?.totalCount ?? null}
        totalPages={page?.totalPages ?? null}
        hasNextPage={page?.hasNextPage ?? false}
        isLoading={loading}
        onPageChange={pageNumber => setPaging({ pageNumber, pageSize: page?.pageSize ?? paging.pageSize })}
        onPageSizeChange={pageSize => setPaging({ pageNumber: 1, pageSize })}
      />

      <AnimatePresence>
        {showAddModal && (
          <AddUserModal
            roles={roles}
            rolesLoading={rolesLoading}
            rolesError={rolesError}
            onReloadRoles={() => void loadRoles()}
            onClose={() => setShowAddModal(false)}
            onAdd={handleAdd}
          />
        )}
        {editUser && (
          <EditUserModal
            user={editUser}
            roles={roles}
            rolesLoading={rolesLoading}
            rolesError={rolesError}
            onReloadRoles={() => void loadRoles()}
            onClose={() => setEditUser(null)}
            onSave={handleSave}
          />
        )}
        {deleteUser && (
          <DeleteConfirmModal user={deleteUser} onClose={() => setDeleteUser(null)} onConfirm={handleDelete} />
        )}
        {passwordUser && (
          <ChangePasswordModal
            user={passwordUser}
            onClose={() => setPasswordUser(null)}
            onSave={handlePasswordChange}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
