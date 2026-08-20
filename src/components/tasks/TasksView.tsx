import React, { useState } from 'react';
import {
  CheckSquare,
  Plus,
  Filter,
  Search,
  List,
  Kanban,
  Calendar as CalendarIcon,
  Clock,
  User,
  Building,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  X,
  FileText
} from 'lucide-react';
import { Task, TaskPriority, TaskStatus, Store, Supplier } from '../../types';
import { Badge } from '../common/Badge';
import { DateField } from '../common/DateField';
import { Modal } from '../common/Modal';

interface TasksViewProps {
  tasks: Task[];
  stores: Store[];
  suppliers: Supplier[];
  onAddTask: (task: Omit<Task, 'id'>) => Promise<void>;
  onUpdateTask: (id: string, updates: Partial<Task>) => Promise<void>;
}

export function TasksView({
  tasks,
  stores,
  suppliers,
  onAddTask,
  onUpdateTask
}: TasksViewProps) {
  const [viewMode, setViewMode] = useState<'LIST' | 'KANBAN' | 'CALENDAR'>('LIST');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [storeFilter, setStoreFilter] = useState<string>('ALL');

  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  // New Task Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [taskType, setTaskType] = useState('OPERATIONAL_CHECK');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [assignedTo, setAssignedTo] = useState('Head Office Team');
  const [dueDate, setDueDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [selectedSupplierId, setSelectedSupplierId] = useState('');

  // Comment state for detail modal
  const [newComment, setNewComment] = useState('');

  // Filter tasks
  const filteredTasks = tasks.filter((t) => {
    const matchesSearch =
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      t.taskNumber.toLowerCase().includes(search.toLowerCase()) ||
      t.description.toLowerCase().includes(search.toLowerCase());

    const matchesStatus = statusFilter === 'ALL' || t.status === statusFilter;
    const matchesPriority = priorityFilter === 'ALL' || t.priority === priorityFilter;
    const matchesStore = storeFilter === 'ALL' || t.storeId === storeFilter;

    return matchesSearch && matchesStatus && matchesPriority && matchesStore;
  });

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title) return;

    const newTaskData: Omit<Task, 'id'> = {
      taskNumber: `TSK-${Math.floor(10000 + Math.random() * 90000)}`,
      title,
      description,
      taskType,
      storeId: selectedStoreId || undefined,
      supplierId: selectedSupplierId || undefined,
      assignedTo,
      createdBy: 'Head Office Manager',
      priority,
      status: 'NEW',
      dueDate,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      comments: [],
      checklist: [
        { id: '1', title: 'Verify task parameters', completed: false },
        { id: '2', title: 'Complete store verification', completed: false }
      ]
    };

    await onAddTask(newTaskData);
    setIsNewModalOpen(false);
    setTitle('');
    setDescription('');
  };

  const handleAddComment = async () => {
    if (!selectedTask || !newComment) return;
    const commentObj = {
      id: `cmt-${Date.now()}`,
      author: 'Head Office User',
      text: newComment,
      createdAt: new Date().toISOString()
    };
    const updatedComments = [...(selectedTask.comments || []), commentObj];
    await onUpdateTask(selectedTask.id, { comments: updatedComments });
    setSelectedTask({ ...selectedTask, comments: updatedComments });
    setNewComment('');
  };

  const priorityBadgeMap: Record<TaskPriority, 'blue' | 'green' | 'amber' | 'red'> = {
    LOW: 'blue',
    MEDIUM: 'green',
    HIGH: 'amber',
    URGENT: 'red'
  };

  const statusBadgeMap: Record<TaskStatus, 'slate' | 'blue' | 'amber' | 'purple' | 'green' | 'red'> = {
    NEW: 'slate',
    IN_PROGRESS: 'blue',
    WAITING_APPROVAL: 'amber',
    WAITING_INFORMATION: 'purple',
    SCHEDULED: 'blue',
    COMPLETED: 'green',
    CANCELLED: 'red',
    FAILED: 'red'
  };

  return (
    <div className="space-y-6">
      {/* View Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <CheckSquare className="w-5 h-5 text-emerald-600" />
            Central Task Management System
          </h1>
          <p className="text-xs text-slate-500">Track head office, store, supplier, and automated operational tasks</p>
        </div>

        <div className="flex items-center gap-2">
          {/* View Toggles */}
          <div className="bg-slate-100 p-1 rounded-lg border border-slate-200 flex items-center gap-1">
            <button
              onClick={() => setViewMode('LIST')}
              className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                viewMode === 'LIST' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>

            <button
              onClick={() => setViewMode('KANBAN')}
              className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                viewMode === 'KANBAN' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>Kanban</span>
            </button>
          </div>

          <button
            onClick={() => setIsNewModalOpen(true)}
            className="bg-blue-600 hover:bg-blue-500 text-white font-semibold px-3.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>New Task</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-700 font-medium focus:outline-none"
        >
          <option value="ALL">All Statuses</option>
          <option value="NEW">New</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="WAITING_APPROVAL">Waiting Approval</option>
          <option value="COMPLETED">Completed</option>
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-700 font-medium focus:outline-none"
        >
          <option value="ALL">All Priorities</option>
          <option value="URGENT">Urgent</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>

        <select
          value={storeFilter}
          onChange={(e) => setStoreFilter(e.target.value)}
          className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-700 font-medium focus:outline-none"
        >
          <option value="ALL">All Stores</option>
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.storeCode} - {s.storeName}
            </option>
          ))}
        </select>
      </div>

      {/* LIST VIEW */}
      {viewMode === 'LIST' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] font-bold text-slate-500">
                <tr>
                  <th className="py-3 px-4">Task #</th>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Assigned To</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400 italic">
                      No tasks found matching current filters.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((task) => (
                    <tr
                      key={task.id}
                      onClick={() => setSelectedTask(task)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-bold text-slate-900">{task.taskNumber}</td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{task.title}</p>
                        <p className="text-[11px] text-slate-500 truncate max-w-xs">{task.description}</p>
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant={priorityBadgeMap[task.priority]}>{task.priority}</Badge>
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant={statusBadgeMap[task.status]}>{task.status.replace('_', ' ')}</Badge>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">{task.assignedTo}</td>
                      <td className="py-3 px-4 text-slate-600 font-medium">{task.dueDate}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateTask(task.id, {
                              status: task.status === 'COMPLETED' ? 'IN_PROGRESS' : 'COMPLETED',
                              completedAt: task.status === 'COMPLETED' ? undefined : new Date().toISOString()
                            });
                          }}
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors ${
                            task.status === 'COMPLETED'
                              ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          {task.status === 'COMPLETED' ? 'Reopen' : 'Mark Done'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* KANBAN VIEW */}
      {viewMode === 'KANBAN' && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {(['NEW', 'IN_PROGRESS', 'WAITING_APPROVAL', 'COMPLETED'] as TaskStatus[]).map((columnStatus) => {
            const colTasks = filteredTasks.filter((t) => t.status === columnStatus);
            return (
              <div key={columnStatus} className="bg-slate-100/70 p-3 rounded-xl border border-slate-200 min-h-[400px] flex flex-col">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    {columnStatus.replace('_', ' ')}
                  </h3>
                  <span className="bg-slate-200 text-slate-700 font-bold text-[10px] px-2 py-0.5 rounded-full">
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-2 flex-1">
                  {colTasks.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => setSelectedTask(t)}
                      className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs hover:border-blue-400 cursor-pointer transition-all"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-bold text-slate-500">{t.taskNumber}</span>
                        <Badge variant={priorityBadgeMap[t.priority]}>{t.priority}</Badge>
                      </div>
                      <p className="text-xs font-bold text-slate-900 leading-snug">{t.title}</p>
                      <p className="text-[11px] text-slate-500 line-clamp-2 mt-1">{t.description}</p>
                      <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500">
                        <span>Due: {t.dueDate}</span>
                        <span className="font-semibold">{t.assignedTo}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE NEW TASK MODAL */}
      <Modal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        title="Create New Operational Task"
        subtitle="Assign tasks to head office or store managers"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Task Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Verify Weekly Deli Temperature Logs"
              className="w-full p-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide detailed instructions or requirements..."
              className="w-full p-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full p-2 border border-slate-200 rounded-lg text-xs"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Due Date</label>
              <DateField size="sm" value={dueDate} onChange={setDueDate} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Assigned To</label>
              <input
                type="text"
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                placeholder="Name or Role"
                className="w-full p-2 border border-slate-200 rounded-lg text-xs"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Store (Optional)</label>
              <select
                value={selectedStoreId}
                onChange={(e) => setSelectedStoreId(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded-lg text-xs"
              >
                <option value="">All Stores / Head Office</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.storeCode} - {s.storeName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsNewModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-semibold shadow-xs"
            >
              Save Task
            </button>
          </div>
        </form>
      </Modal>

      {/* TASK DETAIL / COMMENT MODAL */}
      {selectedTask && (
        <Modal
          isOpen={!!selectedTask}
          onClose={() => setSelectedTask(null)}
          title={`Task ${selectedTask.taskNumber}: ${selectedTask.title}`}
          subtitle={`Created by ${selectedTask.createdBy} on ${selectedTask.createdAt.split('T')[0]}`}
          maxWidth="3xl"
        >
          <div className="space-y-5 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex flex-wrap gap-4 items-center justify-between">
              <div>
                <span className="text-slate-500 font-bold mr-2">Status:</span>
                <Badge variant={statusBadgeMap[selectedTask.status]}>
                  {selectedTask.status.replace('_', ' ')}
                </Badge>
              </div>
              <div>
                <span className="text-slate-500 font-bold mr-2">Priority:</span>
                <Badge variant={priorityBadgeMap[selectedTask.priority]}>{selectedTask.priority}</Badge>
              </div>
              <div>
                <span className="text-slate-500 font-bold mr-2">Due:</span>
                <span className="font-bold text-slate-900">{selectedTask.dueDate}</span>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 mb-1">Description</h4>
              <p className="text-slate-600 bg-white p-3 border border-slate-200 rounded-lg whitespace-pre-wrap">
                {selectedTask.description || 'No description provided.'}
              </p>
            </div>

            {/* Checklist */}
            {selectedTask.checklist && selectedTask.checklist.length > 0 && (
              <div>
                <h4 className="font-bold text-slate-800 mb-2">Checklist Items</h4>
                <div className="space-y-1.5">
                  {selectedTask.checklist.map((chk) => (
                    <label key={chk.id} className="flex items-center gap-2 p-2 bg-slate-50 rounded border border-slate-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={chk.completed}
                        onChange={() => {
                          const updatedChk = selectedTask.checklist?.map((c) =>
                            c.id === chk.id ? { ...c, completed: !c.completed } : c
                          );
                          onUpdateTask(selectedTask.id, { checklist: updatedChk });
                          setSelectedTask({ ...selectedTask, checklist: updatedChk });
                        }}
                        className="rounded text-blue-600"
                      />
                      <span className={chk.completed ? 'line-through text-slate-400' : 'text-slate-800 font-medium'}>
                        {chk.title}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Comments */}
            <div>
              <h4 className="font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-blue-600" />
                Comments & Audit Trail
              </h4>

              <div className="space-y-2 max-h-40 overflow-y-auto mb-3">
                {(selectedTask.comments || []).length === 0 ? (
                  <p className="text-slate-400 italic">No comments yet.</p>
                ) : (
                  selectedTask.comments?.map((c) => (
                    <div key={c.id} className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                      <div className="flex justify-between font-bold text-slate-800 mb-1">
                        <span>{c.author}</span>
                        <span className="text-slate-400 font-normal">{c.createdAt.split('T')[0]}</span>
                      </div>
                      <p className="text-slate-600">{c.text}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Add a comment or update note..."
                  className="flex-1 p-2 border border-slate-200 rounded-lg text-xs"
                />
                <button
                  onClick={handleAddComment}
                  className="bg-slate-800 hover:bg-slate-900 text-white font-bold px-4 rounded-lg"
                >
                  Post
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
