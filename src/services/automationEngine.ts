import { addDocument } from '../lib/firebase';
import { logAudit } from './auditLogger';
import { AutomationRule, AutomationRun, Task } from '../types';

export async function triggerAutomationEvent(
  eventName: string,
  eventData: {
    entityType: string;
    entityId: string;
    storeCode?: string;
    supplierCode?: string;
    details?: string;
  },
  rules: AutomationRule[]
): Promise<void> {
  const activeRules = rules.filter(r => r.enabled);

  for (const rule of activeRules) {
    if (rule.triggerWhen.toLowerCase().includes(eventName.toLowerCase()) || 
        eventName.toLowerCase().includes(rule.triggerWhen.toLowerCase())) {
      
      const runId = `autorun-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const runRecord: Omit<AutomationRun, 'id'> = {
        ruleId: rule.id,
        ruleName: rule.name,
        triggerEvent: eventName,
        status: 'SUCCESS',
        executedAt: new Date().toISOString(),
        details: `Triggered by ${eventData.entityType} (${eventData.entityId}). Action executed: ${rule.thenActions}`
      };

      try {
        await addDocument('automationRuns', runRecord, runId);
        await logAudit('SYSTEM_AUTOMATION', `EXECUTED_RULE: ${rule.name}`, eventData.entityType, eventData.entityId);

        // If rule specifies creating a task, create a task in Firestore
        if (rule.thenActions.toLowerCase().includes('task')) {
          const taskData: Omit<Task, 'id'> = {
            taskNumber: `TSK-${Math.floor(10000 + Math.random() * 90000)}`,
            title: `[AUTOMATION] ${rule.name}`,
            description: `Automated Task generated for ${eventData.entityType} ${eventData.entityId}. ${eventData.details || ''}`,
            taskType: 'AUTOMATION_REVIEW',
            assignedTo: 'Head Office Team',
            createdBy: 'Automation Engine',
            priority: 'HIGH',
            status: 'NEW',
            dueDate: new Date().toISOString().split('T')[0],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            relatedEntityType: eventData.entityType,
            relatedEntityId: eventData.entityId
          };
          await addDocument('tasks', taskData);
        }
      } catch (err: any) {
        console.warn('Automation run execution warning:', err);
      }
    }
  }
}
