import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { ChatWidgetComponent } from './chat-widget.component';
import { AuditLogEntry, ProgramService } from '../services/program.service';
import { ProgramApplication } from '../models/program-application';
import { ChatRoomSummary, ChatService } from '../services/chat.service';
import { AuthService } from '../services/auth.service';

type WorkerQueueFilter = 'ALL' | 'PENDING_ONLY';
type StatusBucket = 'approved' | 'review' | 'rejected';
type WorkerAccordionSection =
  | 'overview-metrics'
  | 'program-search'
  | 'account-search'
  | 'audit-search'
  | 'live-chat-queue';
type WorkerAccordionMode = WorkerAccordionSection | 'overview-all';

interface StatusChartItem {
  label: string;
  count: number;
  color: string;
}

interface ProgramChartItem {
  label: string;
  count: number;
  percent: number;
  color: string;
}

interface RuleStep {
  ruleName: string;
  conditionSummary: string;
  outcomeStatus: string;
  outcomeSummary: string;
}

interface ProgramRuleFlow {
  programType: string;
  fileName: string;
  steps: RuleStep[];
}

interface RuleEngineHook {
  entryPoint: string;
  executionSnippet: string;
  timing: string;
}

interface RuleFileView {
  fileName: string;
  content: string;
}

@Component({
  selector: 'app-worker-portal',
  standalone: true,
  imports: [CommonModule, FormsModule, ChatWidgetComponent],
  template: `
    <div class="worker-container">
      <header>
        <div class="badge">Back Office</div>
        <h1>Back Office Operations Dashboard</h1>
        <p>Use the sections below to navigate Program Search, Account Search, Audit Search, and Live Chat.</p>
      </header>

      <section class="workspace-nav">
        <button type="button" [class.active]="isOverviewMode()" (click)="showOverview()">Overview</button>
        <button type="button" [class.active]="activeSection() === 'live-chat-queue'" (click)="showSection('live-chat-queue')">
          <span class="label-with-icon">
            <svg class="label-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
            </svg>
            Live Chat Queue
          </span>
        </button>
        <button type="button" [class.active]="activeSection() === 'program-search'" (click)="showSection('program-search')">Program Search</button>
        <button type="button" [class.active]="activeSection() === 'account-search'" (click)="showSection('account-search')">Account Search</button>
        <button type="button" [class.active]="activeSection() === 'audit-search'" (click)="showSection('audit-search')">Audit Search</button>
      </section>

      <details class="accordion-card" id="overview-metrics" [open]="isSectionOpen('overview-metrics')">
        <summary (click)="toggleSection('overview-metrics', $event)">
          <div>
            <h3>Portfolio Snapshot</h3>
            <p>Total applications, queue size, and program health at a glance.</p>
          </div>
          <span class="accordion-summary-right">
            <svg class="accordion-chevron" [class.open]="isSectionOpen('overview-metrics')" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z" />
            </svg>
          </span>
        </summary>
        <div class="accordion-body">
          <div class="stats-grid">
            <div class="stat-card blue">
              <label>Total Applications</label>
              <div class="value">{{ allApps().length }}</div>
            </div>
            <div class="stat-card amber">
              <label>Pending Review Queue</label>
              <div class="value">{{ pendingReviewCount() }}</div>
            </div>
            <div class="stat-card red">
              <label>Rejected</label>
              <div class="value">{{ rejectedCount() }}</div>
            </div>
          </div>

          <section class="charts-grid">
            <article class="chart-card">
              <h3>Status Breakdown</h3>
              <div class="donut-layout">
                <div class="donut" [style.background]="statusDonutGradient()">
                  <div class="donut-center">{{ allApps().length }}</div>
                </div>
                <div class="legend">
                  <div class="legend-item" *ngFor="let item of statusChartItems()">
                    <span class="legend-dot" [style.background]="item.color"></span>
                    <span>{{ item.label }}</span>
                    <strong>{{ item.count }}</strong>
                  </div>
                </div>
              </div>
            </article>

            <article class="chart-card">
              <h3>Program Volume</h3>
              <div class="bar-chart">
                <div class="bar-row" *ngFor="let item of programChartItems()">
                  <div class="bar-label">{{ item.label }}</div>
                  <div class="bar-track">
                    <div class="bar-fill" [style.width.%]="item.percent" [style.background]="item.color"></div>
                  </div>
                  <div class="bar-value">{{ item.count }}</div>
                </div>
              </div>
            </article>
          </section>
        </div>
      </details>

      <details class="accordion-card" id="live-chat-queue" [open]="isSectionOpen('live-chat-queue')">
        <summary (click)="toggleSection('live-chat-queue', $event)">
          <div>
            <h3 class="label-with-icon">
              <svg class="label-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
              </svg>
              Live Chat Queue
            </h3>
            <p>Waiting clients and chats currently assigned to you.</p>
          </div>
          <span class="accordion-summary-right">
            <svg class="accordion-chevron" [class.open]="isSectionOpen('live-chat-queue')" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z" />
            </svg>
          </span>
        </summary>
        <div class="accordion-body">
          <section class="chat-queue-card">
            <div class="chat-queue-header">
              <div>
                <h3 class="label-with-icon">
                  <svg class="label-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                  </svg>
                  Live Support Queue
                </h3>
                <p>Waiting clients and chats assigned to you.</p>
              </div>
              <div class="chat-queue-actions">
                <button type="button" class="secondary refresh" (click)="loadChatRooms()" [disabled]="chatRoomsLoading()">
                  {{ chatRoomsLoading() ? 'Refreshing...' : 'Refresh Chats' }}
                </button>
                <button
                  type="button"
                  class="reject-btn"
                  *ngIf="activeChatRoom() as activeRoom"
                  (click)="endChatRoom(activeRoom)">
                  End Active Chat
                </button>
              </div>
            </div>

            <div class="chat-queue-columns">
              <article class="chat-queue-column">
                <h4>Waiting for Supervisor ({{ waitingChatRooms().length }})</h4>
                <div class="chat-room-list">
                  <div class="chat-room-item" *ngFor="let room of waitingChatRooms()">
                    <div class="room-main">
                      <strong>{{ room.applicantName || 'Applicant' }}</strong>
                      <small>Account: {{ room.applicantAccountId || 'N/A' }}</small>
                      <small *ngIf="room.lastMessagePreview">{{ room.lastMessagePreview }}</small>
                    </div>
                    <div class="room-actions">
                      <small>{{ formatChatTime(room.lastMessageAt) }}</small>
                      <button type="button" (click)="joinChatRoom(room)">Join Chat</button>
                    </div>
                  </div>
                  <p class="empty-inline" *ngIf="waitingChatRooms().length === 0">No clients waiting right now.</p>
                </div>
              </article>

              <article class="chat-queue-column">
                <h4>Assigned to You ({{ assignedChatRooms().length }})</h4>
                <div class="chat-room-list">
                  <div
                    class="chat-room-item"
                    [class.active]="activeWorkerRoomId() === room.roomId"
                    *ngFor="let room of assignedChatRooms()">
                    <div class="room-main">
                      <strong>{{ room.applicantName || 'Applicant' }}</strong>
                      <small>Account: {{ room.applicantAccountId || 'N/A' }}</small>
                      <small *ngIf="room.lastMessagePreview">{{ room.lastMessagePreview }}</small>
                    </div>
                    <div class="room-actions">
                      <small>{{ formatChatTime(room.lastMessageAt) }}</small>
                      <div class="row-btns">
                        <button type="button" class="secondary" (click)="openAssignedRoom(room)">Open</button>
                        <button type="button" class="reject-btn" (click)="endChatRoom(room)">End</button>
                      </div>
                    </div>
                  </div>
                  <p class="empty-inline" *ngIf="assignedChatRooms().length === 0">No chats assigned to you yet.</p>
                </div>
              </article>
            </div>

            <small class="error-msg" role="alert" aria-live="assertive" *ngIf="chatRoomsError()">{{ chatRoomsError() }}</small>
          </section>

          <app-chat-widget
            [role]="'WORKER'"
            [displayName]="workerDisplayName()"
            [roomId]="activeWorkerRoomId()"
            [allowRoomSwitch]="false"
            [title]="'Worker Live Chat'">
          </app-chat-widget>
        </div>
      </details>

      <details class="accordion-card" id="program-search" [open]="isSectionOpen('program-search')">
        <summary (click)="toggleSection('program-search', $event)">
          <div>
            <h3>Program Search</h3>
            <p>Filter by program, status, and queue state for fast review.</p>
          </div>
          <span class="accordion-summary-right">
            <svg class="accordion-chevron" [class.open]="isSectionOpen('program-search')" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z" />
            </svg>
          </span>
        </summary>
        <div class="accordion-body">
          <section class="filters-card search-card">
            <div class="queue-toggle">
              <button
                type="button"
                [class.active]="queueFilter() === 'ALL'"
                (click)="queueFilter.set('ALL')">
                All Applications
              </button>
              <button
                type="button"
                [class.active]="queueFilter() === 'PENDING_ONLY'"
                (click)="queueFilter.set('PENDING_ONLY')">
                Pending Review
              </button>
            </div>

            <div class="filter-row">
              <input
                type="text"
                [(ngModel)]="searchText"
                placeholder="Search by account, name, or program..." />
              <select [(ngModel)]="programFilter">
                <option value="ALL">All Programs</option>
                <option value="FOODASSISTANCE">Food Assistance</option>
                <option value="HEALTHCARE">Health Care</option>
                <option value="TRAVELSUPPORT">Student Travel</option>
                <option value="LICENSE">Driver's License</option>
                <option value="TECHSUBSIDY">Tech Subsidy</option>
              </select>
              <select [(ngModel)]="statusFilter">
                <option value="ALL">All Status</option>
                <option value="PENDING">Pending</option>
                <option value="PENDING_REVIEW">Pending Review</option>
                <option value="UNDER_REVIEW">Under Review</option>
                <option value="ADDITIONAL_INFO_REQUIRED">Additional Info Required</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED_UNDERAGE">Rejected</option>
                <option value="UNKNOWN">Unknown</option>
              </select>
              <button type="button" class="secondary refresh" (click)="openRulesCatalog()" [disabled]="rulesLoading()">
                {{ rulesLoading() ? 'Loading Rules...' : 'See Rules' }}
              </button>
              <button type="button" class="secondary refresh" (click)="load()" [disabled]="loading()">
                {{ loading() ? 'Refreshing...' : 'Refresh' }}
              </button>
            </div>
            <small *ngIf="errorMsg()" class="error-msg" role="alert" aria-live="assertive">{{ errorMsg() }}</small>
          </section>

          <div class="table-container" role="region" aria-label="Program applications list" aria-live="polite">
            <table>
              <caption class="sr-only">Program applications — {{ filteredProgramApps().length }} result(s)</caption>
              <thead>
                <tr>
                  <th scope="col">Applicant</th>
                  <th scope="col">Account</th>
                  <th scope="col">Program</th>
                  <th scope="col">Submitted</th>
                  <th scope="col">Status</th>
                  <th scope="col">Details</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let app of filteredProgramApps()">
                  <td>
                    <div class="name">{{ app.applicant?.firstName || 'Legacy' }} {{ app.applicant?.lastName || 'Applicant' }}</div>
                  </td>
                  <td>
                    <div class="account">{{ app.applicant?.accountNumber || 'N/A' }}</div>
                  </td>
                  <td>
                    <span class="program-type">{{ app.programType }}</span>
                  </td>
                  <td>
                    <span class="submitted">{{ formatDate(app.submissionDate) }}</span>
                  </td>
                  <td>
                    <span class="status-badge" [class]="statusClass(app.status)">{{ statusLabel(app.status) }}</span>
                    <div *ngIf="app.flagReason" class="flag-reason">{{ app.flagReason }}</div>
                  </td>
                  <td>
                    <div *ngIf="app.programType === 'LICENSE'" class="detail-text">
                      Official age: {{ $any(app).officialAge ?? 'N/A' }} | Quiz: {{ $any(app).quizScore ?? 0 }}/{{ $any(app).quizTotal ?? 0 }}
                    </div>
                    <div *ngIf="app.programType === 'FOODASSISTANCE'" class="detail-text">
                      Household: {{ $any(app).householdSize ?? 'N/A' }} | Income: &#36;{{ $any(app).reportedMonthlyIncome ?? 0 }}
                    </div>
                    <div *ngIf="app.programType === 'HEALTHCARE'" class="detail-text">
                      Employment: {{ $any(app).employmentStatus || 'N/A' }} | Gender: {{ $any(app).gender || 'N/A' }}
                    </div>
                    <div *ngIf="app.programType === 'TRAVELSUPPORT'" class="detail-text">
                      School: {{ $any(app).schoolName || 'N/A' }} | Student ID: {{ $any(app).studentId || 'N/A' }}
                    </div>
                    <div *ngIf="app.programType === 'TECHSUBSIDY'" class="detail-text">
                      Occupation: {{ $any(app).techOccupation || 'N/A' }}
                    </div>
                  </td>
                  <td>
                    <div class="flex-actions">
                      <button (click)="viewApplication(app)" class="secondary">View Application</button>
                      <button (click)="openRulesFlowForApp(app)" class="secondary">Rules Flow</button>
                      <button (click)="viewNotice(app.id!)" class="secondary">View Notice</button>
                      <button *ngIf="canApprove(app.status)" (click)="approve(app.id!)" class="approve-btn">Approve</button>
                      <button *ngIf="canReject(app.status)" (click)="reject(app.id!)" class="reject-btn">Reject</button>
                    </div>
                  </td>
                </tr>
                <tr *ngIf="filteredProgramApps().length === 0">
                  <td colspan="7" style="text-align: center; padding: 40px; color: #a0aec0;">No applications found for the current filters.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </details>

      <details class="accordion-card" id="account-search" [open]="isSectionOpen('account-search')">
        <summary (click)="toggleSection('account-search', $event)">
          <div>
            <h3>Account Search</h3>
            <p>Find applications quickly by account number.</p>
          </div>
          <span class="accordion-summary-right">
            <svg class="accordion-chevron" [class.open]="isSectionOpen('account-search')" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z" />
            </svg>
          </span>
        </summary>
        <div class="accordion-body">
          <section class="filters-card search-card">
            <div class="section-header">
              <div>
                <h3>Account Search</h3>
                <p>Look up all applications for one account quickly.</p>
              </div>
              <button type="button" class="secondary refresh" (click)="clearAccountSearch()">
                Clear Account Filters
              </button>
            </div>
            <div class="filter-row account-filter-row">
              <input
                type="text"
                [(ngModel)]="accountSearchText"
                placeholder="Search by account number (ex: ACC-B740E00C)" />
            </div>
            <small class="section-note" *ngIf="!accountSearchText.trim()">
              Enter an account number to display applications for that account.
            </small>
            <small class="section-note" *ngIf="accountSearchText.trim()">
              Showing {{ filteredAccountApps().length }} application(s) for account query "{{ accountSearchText.trim() }}".
            </small>
          </section>

          <div class="table-container" role="region" aria-label="Account applications list">
            <table>
              <caption class="sr-only">Applications for account "{{ accountSearchText.trim() || 'all' }}" — {{ filteredAccountApps().length }} result(s)</caption>
              <thead>
                <tr>
                  <th scope="col">Applicant</th>
                  <th scope="col">Account</th>
                  <th scope="col">Program</th>
                  <th scope="col">Submitted</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let app of filteredAccountApps()">
                  <td>
                    <div class="name">{{ app.applicant?.firstName || 'Legacy' }} {{ app.applicant?.lastName || 'Applicant' }}</div>
                  </td>
                  <td>
                    <div class="account">{{ app.applicant?.accountNumber || 'N/A' }}</div>
                  </td>
                  <td>
                    <span class="program-type">{{ app.programType }}</span>
                  </td>
                  <td>
                    <span class="submitted">{{ formatDate(app.submissionDate) }}</span>
                  </td>
                  <td>
                    <span class="status-badge" [class]="statusClass(app.status)">{{ statusLabel(app.status) }}</span>
                  </td>
                  <td>
                    <div class="flex-actions">
                      <button (click)="viewApplication(app)" class="secondary">View Application</button>
                      <button (click)="viewNotice(app.id!)" class="secondary">View Notice</button>
                    </div>
                  </td>
                </tr>
                <tr *ngIf="accountSearchText.trim() && filteredAccountApps().length === 0">
                  <td colspan="6" style="text-align: center; padding: 28px; color: #64748b;">No applications found for this account.</td>
                </tr>
                <tr *ngIf="!accountSearchText.trim()">
                  <td colspan="6" style="text-align: center; padding: 28px; color: #64748b;">Search by account to load matching applications.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </details>

      <details class="accordion-card" id="audit-search" [open]="isSectionOpen('audit-search')">
        <summary (click)="toggleSection('audit-search', $event)">
          <div>
            <h3>Audit Search</h3>
            <p>Kafka + Mongo-backed activity logs for compliance visibility.</p>
          </div>
          <span class="accordion-summary-right">
            <svg class="accordion-chevron" [class.open]="isSectionOpen('audit-search')" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z" />
            </svg>
          </span>
        </summary>
        <div class="accordion-body">
          <section class="filters-card audit-card">
            <div class="audit-header">
              <div>
                <h3>Audit Search</h3>
                <p>Kafka + Mongo-backed logs for worker and applicant actions.</p>
              </div>
              <div class="audit-actions">
                <input
                  type="text"
                  [(ngModel)]="auditAccountFilter"
                  placeholder="Filter by account number (ex: ACC-B740E00C)" />
                <button type="button" (click)="loadAuditLogs()" [disabled]="auditLoading()">
                  {{ auditLoading() ? 'Searching...' : 'Search' }}
                </button>
                <button type="button" class="secondary" (click)="clearAuditFilter()" [disabled]="auditLoading()">
                  Clear
                </button>
              </div>
            </div>

            <div class="audit-table-wrap">
              <table class="audit-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Event</th>
                    <th>Account</th>
                    <th>Actor</th>
                    <th>Context</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let entry of auditLogs()">
                    <td>{{ formatDate(entry.occurredAt) }}</td>
                    <td>{{ labelAuditEvent(entry.eventType) }}</td>
                    <td>{{ entry.accountNumber || 'N/A' }}</td>
                    <td>{{ entry.actor || 'System' }} ({{ entry.actorRole || 'SYSTEM' }})</td>
                    <td>{{ labelAuditContext(entry) }}</td>
                    <td>{{ entry.details || entry.outcome || entry.status || 'N/A' }}</td>
                  </tr>
                  <tr *ngIf="!auditLoading() && auditLogs().length === 0">
                    <td colspan="6" class="empty-audit">No audit logs found for this filter.</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <small *ngIf="auditError()" class="error-msg" role="alert" aria-live="assertive">{{ auditError() }}</small>
          </section>
        </div>
      </details>

      <div class="app-modal-backdrop" *ngIf="selectedApplication() as app" (click)="closeApplicationView()"
           role="dialog" aria-modal="true" aria-labelledby="app-modal-title">
        <section class="app-modal" (click)="$event.stopPropagation()">
          <div class="app-modal-header">
            <h3 id="app-modal-title">Application #{{ app.id }}</h3>
            <button type="button" class="secondary close-btn" (click)="closeApplicationView()" aria-label="Close application detail">Close</button>
          </div>

          <div class="app-meta-grid">
            <div><label>Applicant</label><p>{{ app.applicant?.firstName || 'Legacy' }} {{ app.applicant?.lastName || 'Applicant' }}</p></div>
            <div><label>Account</label><p>{{ app.applicant?.accountNumber || 'N/A' }}</p></div>
            <div><label>Program</label><p>{{ app.programType || 'N/A' }}</p></div>
            <div><label>Status</label><p>{{ statusLabel(app.status) }}</p></div>
            <div><label>Submitted</label><p>{{ formatDate(app.submissionDate) }}</p></div>
            <div><label>Reason</label><p>{{ app.flagReason || 'None' }}</p></div>
          </div>

          <h4>Applicant Profile</h4>
          <div class="app-values-grid">
            <div><label>Date of Birth</label><p>{{ formatDateOnly(app.applicant?.dob) }}</p></div>
            <div><label>Street Address</label><p>{{ app.applicant?.address || 'N/A' }}</p></div>
            <div><label>State</label><p>{{ app.applicant?.state || 'N/A' }}</p></div>
            <div><label>Zip Code</label><p>{{ app.applicant?.zipCode || 'N/A' }}</p></div>
            <div><label>Country</label><p>{{ app.applicant?.country || 'N/A' }}</p></div>
            <div><label>Monthly Household Income</label><p>{{ formatCurrency(app.applicant?.monthlyIncome) }}</p></div>
            <div><label>Student</label><p>{{ yesNo(app.applicant?.isStudent) }}</p></div>
          </div>

          <h4>Submitted Program Details</h4>
          <div class="app-values-grid" *ngIf="app.programType === 'FOODASSISTANCE'">
            <div><label>Household Size</label><p>{{ $any(app).householdSize ?? 'N/A' }}</p></div>
            <div><label>Reported Monthly Income</label><p>{{ formatCurrency($any(app).reportedMonthlyIncome) }}</p></div>
            <div><label>Prior Benefit Denial</label><p>{{ yesNo($any(app).hadPriorBenefitDenial) }}</p></div>
            <div><label>Receiving Other Aid</label><p>{{ yesNo($any(app).receivesOtherAidPrograms) }}</p></div>
            <div><label>Dependent Children</label><p>{{ yesNo($any(app).hasDependentChildren) }}</p></div>
          </div>

          <div class="app-values-grid" *ngIf="app.programType === 'HEALTHCARE'">
            <div><label>Gender</label><p>{{ $any(app).gender || 'N/A' }}</p></div>
            <div><label>Employment Status</label><p>{{ $any(app).employmentStatus || 'N/A' }}</p></div>
            <div><label>Pregnant</label><p>{{ yesNo($any(app).pregnant) }}</p></div>
            <div><label>Minor in Household</label><p>{{ yesNo($any(app).minorInHousehold) }}</p></div>
            <div><label>Pre-existing Conditions</label><p>{{ yesNo($any(app).hasPreExistingConditions) }}</p></div>
            <div><label>Disability</label><p>{{ yesNo($any(app).hasDisability) }}</p></div>
            <div><label>Veteran</label><p>{{ yesNo($any(app).veteran) }}</p></div>
          </div>

          <div class="app-values-grid" *ngIf="app.programType === 'TRAVELSUPPORT'">
            <div><label>School / College</label><p>{{ $any(app).schoolName || 'N/A' }}</p></div>
            <div><label>Student ID</label><p>{{ $any(app).studentId || 'N/A' }}</p></div>
            <div><label>Major</label><p>{{ $any(app).major || 'N/A' }}</p></div>
            <div><label>Enrollment Date</label><p>{{ formatDateOnly($any(app).enrollmentDate) }}</p></div>
            <div><label>Full-time Student</label><p>{{ yesNo($any(app).fullTimeStudent) }}</p></div>
          </div>

          <div class="app-values-grid" *ngIf="app.programType === 'LICENSE'">
            <div><label>Official Age</label><p>{{ $any(app).officialAge ?? 'N/A' }}</p></div>
            <div><label>Vision Score</label><p>{{ $any(app).visionScore || 'N/A' }}</p></div>
            <div><label>Quiz Score</label><p>{{ ($any(app).quizScore ?? 0) + '/' + ($any(app).quizTotal ?? 0) }}</p></div>
            <div><label>Game Score</label><p>{{ $any(app).gameScore ?? 'N/A' }}</p></div>
            <div><label>Game Duration</label><p>{{ ($any(app).gameDurationSeconds ?? 0) + ' sec' }}</p></div>
            <div><label>Driving Test Passed</label><p>{{ yesNo($any(app).gamePassed) }}</p></div>
          </div>

          <div class="app-values-grid" *ngIf="app.programType === 'TECHSUBSIDY'">
            <div><label>Tech Occupation</label><p>{{ $any(app).techOccupation || 'N/A' }}</p></div>
            <div><label>GitHub URL</label><p>{{ $any(app).githubUrl || 'N/A' }}</p></div>
          </div>

          <p class="no-rules" *ngIf="app.programType !== 'FOODASSISTANCE' && app.programType !== 'HEALTHCARE' && app.programType !== 'TRAVELSUPPORT' && app.programType !== 'LICENSE' && app.programType !== 'TECHSUBSIDY'">
            Program-specific values are not available for this record.
          </p>
        </section>
      </div>

      <div class="app-modal-backdrop" *ngIf="rulesModalOpen()" (click)="closeRulesModal()"
           role="dialog" aria-modal="true" aria-labelledby="rules-modal-title">
        <section class="app-modal rules-modal" (click)="$event.stopPropagation()">
          <div class="app-modal-header">
            <h3 id="rules-modal-title">Rules Flow (Simple View)</h3>
            <button type="button" class="secondary close-btn" (click)="closeRulesModal()" aria-label="Close rules flow">Close</button>
          </div>

          <details class="engine-hook" *ngIf="ruleEngineHook() as hook">
            <summary>Technical Rule Engine Details (Optional)</summary>
            <p><strong>Entry:</strong> {{ hook.entryPoint }}</p>
            <p><strong>Execution:</strong> {{ hook.executionSnippet }}</p>
            <p><strong>Timing:</strong> {{ hook.timing }}</p>
          </details>

          <div class="flow-tabs" *ngIf="ruleFlows().length">
            <button
              type="button"
              *ngFor="let flow of ruleFlows()"
              [class.active]="selectedRulesProgram() === flow.programType"
              (click)="selectedRulesProgram.set(flow.programType)">
              {{ programLabel(flow.programType) }}
            </button>
          </div>

          <div class="decision-banner" *ngIf="selectedRulesApp() as app">
            <p><strong>Application #{{ app.id }}:</strong> {{ programLabel(app.programType || '') }}</p>
            <p><strong>Current Result:</strong> {{ statusLabel(app.status) }}</p>
            <p><strong>Rule That Decided This:</strong> {{ matchedRuleName(app) }}</p>
            <p><strong>Why:</strong> {{ matchedRuleReason(app) }}</p>
          </div>

          <div class="flow-visual" *ngIf="selectedProgramFlow() as flow; else noRules">
            <div class="flow-file">Source: {{ flow.fileName }}</div>
            <div class="flow-step-wrap" *ngFor="let step of flow.steps; let last = last">
              <div class="flow-step" [class.matched]="isMatchedStep(step)">
                <div class="step-title">{{ step.ruleName }}</div>
                <div class="step-if"><strong>When:</strong> {{ humanizeCondition(step.conditionSummary) }}</div>
                <div class="step-then"><strong>System Result:</strong> {{ statusLabel(step.outcomeStatus) }} - {{ step.outcomeSummary }}</div>
                <div class="step-match" *ngIf="isMatchedStep(step)">This is the rule that matched this application.</div>
              </div>
              <div class="flow-arrow" *ngIf="!last">↓</div>
            </div>
          </div>

          <ng-template #noRules>
            <p class="no-rules">No rule flow data found for the selected program.</p>
          </ng-template>

          <details class="rule-code" *ngIf="selectedRuleFileContent() as sourceCode">
            <summary>Show Technical DRL Source</summary>
            <pre>{{ sourceCode }}</pre>
          </details>

          <small class="error-msg" role="alert" aria-live="assertive" *ngIf="rulesError()">{{ rulesError() }}</small>
        </section>
      </div>

    </div>
  `,
  styles: [`
    .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
    .worker-container { padding: 40px; font-family: 'Inter', sans-serif; background: #f7fafc; min-height: 100vh; }
    header { margin-bottom: 40px; }
    .badge { display: inline-block; padding: 4px 12px; background: #ebf8ff; color: #2b6cb0; border-radius: 20px; font-size: 12px; font-weight: 700; margin-bottom: 12px; }
    h1 { color: #2d3748; margin: 0; }
    header p { color: #64748b; margin-top: 8px; }

    .workspace-nav {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 16px;
      background: #fff;
      border-radius: 12px;
      padding: 12px;
      box-shadow: 0 2px 5px rgba(0,0,0,0.06);
      border: 1px solid #dbeafe;
    }

    .workspace-nav button {
      display: inline-flex;
      align-items: center;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      padding: 7px 12px;
      font-size: 12px;
      font-weight: 700;
      color: #334155;
      background: #f8fafc;
      cursor: pointer;
    }

    .label-with-icon {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .label-icon {
      width: 14px;
      height: 14px;
      stroke: currentColor;
      fill: none;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
      flex-shrink: 0;
    }

    .workspace-nav button:hover {
      border-color: #1d4ed8;
      color: #1d4ed8;
      background: #eff6ff;
    }

    .workspace-nav button.active {
      background: #1d4ed8;
      border-color: #1d4ed8;
      color: #fff;
    }

    [id] {
      scroll-margin-top: 12px;
    }

    .accordion-card {
      background: #fff;
      border: 1px solid #dbeafe;
      border-radius: 12px;
      margin-bottom: 16px;
      box-shadow: 0 2px 5px rgba(0,0,0,0.06);
      overflow: hidden;
    }

    .accordion-card > summary {
      list-style: none;
      cursor: pointer;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding: 12px 16px;
      background: #f8fafc;
    }

    .accordion-card > summary::-webkit-details-marker {
      display: none;
    }

    .accordion-card > summary h3 {
      margin: 0;
      color: #0f172a;
      font-size: 16px;
    }

    .accordion-card > summary p {
      margin: 4px 0 0 0;
      color: #475569;
      font-size: 13px;
    }

    .accordion-card[open] > summary {
      border-bottom: 1px solid #e2e8f0;
      background: #eff6ff;
    }

    .accordion-summary-right {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      border-radius: 999px;
      background: #dbeafe;
      color: #1d4ed8;
      flex-shrink: 0;
    }

    .accordion-chevron {
      width: 18px;
      height: 18px;
      fill: currentColor;
      transition: transform 0.2s ease;
    }

    .accordion-chevron.open {
      transform: rotate(180deg);
    }

    .accordion-body {
      padding: 14px 16px 16px;
    }

    .accordion-body > :last-child {
      margin-bottom: 0;
    }

    .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; margin-bottom: 16px; }
    .stat-card { background: white; padding: 20px; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .stat-card.blue { border-top: 4px solid #3182ce; }
    .stat-card.amber { border-top: 4px solid #f59e0b; }
    .stat-card.red { border-top: 4px solid #e53e3e; }
    .stat-card label { color: #718096; font-size: 14px; }
    .stat-card .value { font-size: 32px; font-weight: 700; color: #2d3748; }

    .charts-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
      margin-bottom: 16px;
    }

    .chart-card {
      background: #fff;
      border-radius: 12px;
      padding: 16px;
      box-shadow: 0 2px 5px rgba(0,0,0,0.06);
    }

    .chart-card h3 {
      margin: 0 0 12px 0;
      color: #0f172a;
      font-size: 16px;
    }

    .donut-layout {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 16px;
      align-items: center;
    }

    .donut {
      width: 120px;
      height: 120px;
      border-radius: 50%;
      position: relative;
      display: grid;
      place-items: center;
      flex-shrink: 0;
    }

    .donut-center {
      width: 72px;
      height: 72px;
      border-radius: 50%;
      background: #fff;
      color: #111827;
      font-weight: 800;
      display: grid;
      place-items: center;
      font-size: 20px;
      border: 1px solid #e2e8f0;
    }

    .legend {
      display: grid;
      gap: 8px;
    }

    .legend-item {
      display: grid;
      grid-template-columns: auto 1fr auto;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: #334155;
    }

    .legend-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      display: inline-block;
    }

    .bar-chart {
      display: grid;
      gap: 10px;
    }

    .bar-row {
      display: grid;
      grid-template-columns: 120px 1fr 40px;
      align-items: center;
      gap: 10px;
    }

    .bar-label {
      font-size: 12px;
      color: #334155;
      font-weight: 600;
    }

    .bar-track {
      height: 10px;
      border-radius: 999px;
      background: #e2e8f0;
      overflow: hidden;
    }

    .bar-fill {
      height: 100%;
      border-radius: 999px;
    }

    .bar-value {
      font-size: 12px;
      font-weight: 700;
      color: #334155;
      text-align: right;
    }

    .filters-card { background: #fff; border-radius: 12px; padding: 16px; margin-bottom: 16px; box-shadow: 0 2px 5px rgba(0,0,0,0.06); }
    .search-card { border: 1px solid #e2e8f0; }
    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
      flex-wrap: wrap;
    }
    .section-header h3 {
      margin: 0;
      color: #0f172a;
      font-size: 16px;
    }
    .section-header p {
      margin: 4px 0 0 0;
      color: #475569;
      font-size: 13px;
    }
    .section-note {
      margin-top: 10px;
      color: #475569;
      font-size: 12px;
      display: block;
    }
    .queue-toggle { display: flex; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
    .queue-toggle button {
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      border-radius: 8px;
      padding: 8px 12px;
      cursor: pointer;
      font-weight: 600;
    }
    .queue-toggle button.active {
      background: #1d4ed8;
      color: #fff;
      border-color: #1d4ed8;
    }

    .filter-row { display: grid; grid-template-columns: 1.5fr 1fr 1fr auto auto; gap: 10px; align-items: center; }
    .account-filter-row {
      grid-template-columns: 1fr;
    }
    .filter-row input, .filter-row select {
      width: 100%;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 9px 10px;
      font-size: 14px;
      box-sizing: border-box;
      background: #fff;
    }
    .error-msg { color: #b91c1c; font-size: 12px; margin-top: 8px; display: block; }

    .audit-card {
      border: 1px solid #dbeafe;
    }

    .audit-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 10px;
      flex-wrap: wrap;
    }

    .audit-header h3 {
      margin: 0;
      color: #0f172a;
      font-size: 16px;
    }

    .audit-header p {
      margin: 4px 0 0 0;
      color: #475569;
      font-size: 13px;
    }

    .audit-actions {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }

    .audit-actions input {
      min-width: 280px;
      max-width: 360px;
    }

    .audit-table-wrap {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      overflow: auto;
      background: #fff;
    }

    .audit-table {
      width: 100%;
      border-collapse: collapse;
      min-width: 760px;
    }

    .audit-table th {
      background: #eff6ff;
      color: #1e3a8a;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.2px;
      padding: 10px 12px;
    }

    .audit-table td {
      font-size: 12px;
      color: #1f2937;
      padding: 10px 12px;
      border-bottom: 1px solid #f1f5f9;
      vertical-align: top;
    }

    .empty-audit {
      text-align: center;
      color: #64748b;
      padding: 18px 8px;
    }

    .chat-queue-card {
      background: #fff;
      border-radius: 12px;
      padding: 16px;
      margin-bottom: 16px;
      box-shadow: 0 2px 5px rgba(0,0,0,0.06);
      border: 1px solid #dbeafe;
    }

    .chat-queue-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      margin-bottom: 12px;
    }

    .chat-queue-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }

    .chat-queue-header h3 {
      margin: 0;
      font-size: 16px;
      color: #0f172a;
    }

    .accordion-card > summary h3 .label-icon,
    .chat-queue-header h3 .label-icon {
      width: 16px;
      height: 16px;
    }

    .chat-queue-header p {
      margin: 4px 0 0 0;
      font-size: 13px;
      color: #475569;
    }

    .chat-queue-columns {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }

    .chat-queue-column {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 10px;
      background: #f8fafc;
    }

    .chat-queue-column h4 {
      margin: 0 0 8px 0;
      font-size: 13px;
      color: #1e293b;
    }

    .chat-room-list {
      display: grid;
      gap: 8px;
    }

    .chat-room-item {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 8px;
      background: #fff;
    }

    .chat-room-item.active {
      border-color: #2563eb;
      box-shadow: 0 0 0 1px #93c5fd inset;
    }

    .room-main {
      min-width: 0;
      display: grid;
      gap: 2px;
    }

    .room-main strong {
      font-size: 13px;
      color: #0f172a;
    }

    .room-main small {
      font-size: 11px;
      color: #475569;
      word-break: break-word;
    }

    .room-actions {
      display: grid;
      justify-items: end;
      align-content: space-between;
      gap: 6px;
      min-width: 110px;
    }

    .row-btns {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }

    .room-actions small {
      font-size: 11px;
      color: #64748b;
      text-align: right;
    }

    .empty-inline {
      margin: 0;
      font-size: 12px;
      color: #64748b;
      padding: 6px 0;
    }
    
    .table-container { background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.05); }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; background: #edf2f7; padding: 16px; color: #4a5568; font-size: 14px; }
    td { padding: 16px; border-bottom: 1px solid #edf2f7; vertical-align: middle; }
    .name { font-weight: 600; color: #2d3748; }
    .account { font-size: 12px; color: #1f2937; font-weight: 600; }
    .submitted { font-size: 12px; color: #4b5563; }
    .program-type { font-weight: 700; color: #4a5568; font-size: 0.85em; }
    
    .status-badge { padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: 700; text-transform: uppercase; }
    .approved { background: #f0fff4; color: #2f855a; }
    .rejected { background: #fff5f5; color: #c53030; }
    .pending { background: #fffbeb; color: #92400e; }
    .review { background: #eff6ff; color: #1d4ed8; }
    .flag-reason { margin-top: 4px; font-size: 11px; color: #64748b; max-width: 240px; }
    
    .detail-text { font-size: 12px; color: #718096; }
    .flex-actions { display: flex; gap: 8px; }
    button.secondary { background: #edf2f7; color: #4a5568; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 12px; }
    button.secondary.refresh { white-space: nowrap; }
    button.approve-btn { background: #48bb78; color: white; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 12px; }
    button.reject-btn { background: #f56565; color: white; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 12px; }
    button:hover { filter: brightness(0.9); }

    .app-modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.55);
      display: grid;
      place-items: center;
      padding: 16px;
      z-index: 1200;
    }

    .app-modal {
      width: min(900px, 100%);
      max-height: 85vh;
      overflow: auto;
      background: #fff;
      border-radius: 14px;
      padding: 16px;
      box-shadow: 0 20px 40px rgba(0,0,0,0.25);
    }

    .app-modal-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      margin-bottom: 12px;
    }

    .app-modal-header h3 {
      margin: 0;
      color: #0f172a;
    }

    .close-btn {
      white-space: nowrap;
    }

    .rules-modal {
      width: min(980px, 100%);
    }

    .engine-hook {
      background: #f8fafc;
      border: 1px solid #dbeafe;
      border-radius: 10px;
      padding: 10px;
      margin-bottom: 12px;
    }

    .engine-hook summary {
      cursor: pointer;
      font-weight: 700;
      color: #1e3a8a;
      font-size: 13px;
      margin-bottom: 8px;
    }

    .engine-hook p {
      margin: 8px 0 0 0;
      color: #334155;
      font-size: 13px;
      word-break: break-word;
    }

    .flow-tabs {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }

    .flow-tabs button {
      border: 1px solid #cbd5e1;
      background: #fff;
      color: #334155;
      border-radius: 999px;
      padding: 7px 12px;
      cursor: pointer;
      font-size: 12px;
      font-weight: 700;
    }

    .flow-tabs button.active {
      background: #1d4ed8;
      color: #fff;
      border-color: #1d4ed8;
    }

    .decision-banner {
      border: 1px solid #fcd34d;
      background: #fffbeb;
      border-radius: 10px;
      padding: 10px;
      margin-bottom: 12px;
    }

    .decision-banner p {
      margin: 0 0 5px 0;
      font-size: 13px;
      color: #78350f;
      word-break: break-word;
    }

    .decision-banner p:last-child {
      margin-bottom: 0;
    }

    .flow-file {
      margin-bottom: 8px;
      font-size: 12px;
      color: #475569;
      font-weight: 700;
    }

    .flow-step-wrap {
      display: grid;
      justify-items: center;
    }

    .flow-step {
      width: 100%;
      border: 1px solid #dbeafe;
      background: #f8fbff;
      border-radius: 10px;
      padding: 10px;
    }

    .flow-step.matched {
      border-color: #16a34a;
      background: #f0fdf4;
      box-shadow: 0 0 0 1px #86efac inset;
    }

    .step-title {
      font-size: 13px;
      font-weight: 800;
      color: #1e293b;
      margin-bottom: 4px;
    }

    .step-if,
    .step-then {
      font-size: 12px;
      color: #334155;
      margin-bottom: 3px;
      line-height: 1.35;
    }

    .step-match {
      margin-top: 6px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border-radius: 999px;
      background: #dcfce7;
      color: #166534;
      font-size: 11px;
      font-weight: 700;
      padding: 3px 8px;
    }

    .flow-arrow {
      font-size: 20px;
      color: #64748b;
      padding: 2px 0;
    }

    .rule-code {
      margin-top: 12px;
    }

    .rule-code summary {
      cursor: pointer;
      font-weight: 700;
      color: #1e293b;
      margin-bottom: 8px;
    }

    .no-rules {
      color: #64748b;
      font-size: 13px;
      margin: 0;
    }

    .app-meta-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 12px;
    }

    .app-meta-grid label {
      display: block;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      color: #64748b;
      margin-bottom: 2px;
      font-weight: 700;
    }

    .app-meta-grid p {
      margin: 0;
      color: #0f172a;
      font-size: 13px;
      word-break: break-word;
    }

    .app-modal h4 {
      margin: 0 0 8px 0;
      color: #1e293b;
      font-size: 14px;
    }

    .app-values-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 12px;
    }

    .app-values-grid label {
      display: block;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      color: #64748b;
      margin-bottom: 2px;
      font-weight: 700;
    }

    .app-values-grid p {
      margin: 0;
      color: #0f172a;
      font-size: 13px;
      word-break: break-word;
    }

    pre {
      margin: 0;
      background: #0f172a;
      color: #e2e8f0;
      border-radius: 10px;
      padding: 12px;
      font-size: 12px;
      overflow: auto;
    }

    @media (max-width: 1000px) {
      .worker-container { padding: 16px; }
      .workspace-nav { padding: 10px; }
      .accordion-card > summary { padding: 10px 12px; }
      .accordion-body { padding: 12px; }
      .charts-grid { grid-template-columns: 1fr; }
      .donut-layout { grid-template-columns: 1fr; }
      .filter-row { grid-template-columns: 1fr; }
      .chat-queue-columns { grid-template-columns: 1fr; }
      .queue-toggle button { flex: 1 1 auto; text-align: center; }
      .flex-actions { flex-wrap: wrap; }
      .app-meta-grid { grid-template-columns: 1fr; }
      .app-values-grid { grid-template-columns: 1fr; }
      .table-container { overflow-x: auto; }
      table { min-width: 980px; }
    }

    @media (max-width: 760px) {
      .worker-container { padding: 10px; }
      header { margin-bottom: 20px; }
      .accordion-card > summary { flex-direction: column; align-items: flex-start; }
      .accordion-summary-right { align-self: flex-end; }
      .stats-grid { grid-template-columns: 1fr; gap: 12px; margin-bottom: 20px; }
      .bar-row { grid-template-columns: 84px 1fr 32px; gap: 6px; }
      .bar-label, .bar-value { font-size: 11px; }
      .filters-card { padding: 12px; }
      .chat-queue-card { padding: 12px; }
      .audit-actions input { min-width: 220px; max-width: 100%; }
      .chat-queue-header { flex-direction: column; align-items: flex-start; }
      .chat-queue-actions { width: 100%; justify-content: flex-start; }
      .room-actions { min-width: 88px; }
      .filter-row input, .filter-row select { font-size: 13px; }
      .table-container { border-radius: 10px; }
      th:nth-child(4), td:nth-child(4),
      th:nth-child(6), td:nth-child(6) {
        display: none;
      }
      th, td { padding: 10px; }
      table { min-width: 680px; }
    }
  `]
})
export class WorkerPortalComponent implements OnInit, OnDestroy {
  private programService = inject(ProgramService);
  private chatService = inject(ChatService);
  private authService = inject(AuthService);
  private refreshTimer: ReturnType<typeof setInterval> | null = null;

  private readonly pendingReviewStatuses = new Set([
    'PENDING',
    'PENDING_REVIEW',
    'UNDER_REVIEW',
    'ADDITIONAL_INFO_REQUIRED',
    'UNKNOWN'
  ]);
  private readonly statusColors: Record<StatusBucket, string> = {
    approved: '#16a34a',
    review: '#2563eb',
    rejected: '#dc2626'
  };
  private readonly programColors: Record<string, string> = {
    FOODASSISTANCE: '#16a34a',
    HEALTHCARE: '#0ea5e9',
    TRAVELSUPPORT: '#f59e0b',
    LICENSE: '#8b5cf6'
  };

  allApps = signal<ProgramApplication[]>([]);
  activeSection = signal<WorkerAccordionMode>('overview-all');
  queueFilter = signal<WorkerQueueFilter>('ALL');
  loading = signal(false);
  errorMsg = signal('');
  selectedApplication = signal<ProgramApplication | null>(null);
  rulesModalOpen = signal(false);
  rulesLoading = signal(false);
  rulesError = signal('');
  selectedRulesProgram = signal<string>('FOODASSISTANCE');
  selectedRulesApp = signal<ProgramApplication | null>(null);
  ruleFlows = signal<ProgramRuleFlow[]>([]);
  ruleFiles = signal<RuleFileView[]>([]);
  ruleEngineHook = signal<RuleEngineHook | null>(null);
  chatRooms = signal<ChatRoomSummary[]>([]);
  chatRoomsLoading = signal(false);
  chatRoomsError = signal('');
  activeWorkerRoomId = signal('');
  auditLogs = signal<AuditLogEntry[]>([]);
  auditLoading = signal(false);
  auditError = signal('');

  searchText = '';
  accountSearchText = '';
  programFilter = 'ALL';
  statusFilter = 'ALL';
  auditAccountFilter = '';

  ngOnInit() {
    this.load();
    this.loadChatRooms();
    this.loadAuditLogs();
    this.startAutoRefresh();
  }

  ngOnDestroy() {
    this.stopAutoRefresh();
  }

  showOverview() {
    this.activeSection.set('overview-all');
  }

  isOverviewMode() {
    const active = this.activeSection();
    return active === 'overview-all' || active === 'overview-metrics';
  }

  isSectionOpen(section: WorkerAccordionSection) {
    const active = this.activeSection();
    return active === 'overview-all' || active === section;
  }

  showSection(section: WorkerAccordionSection) {
    this.activeSection.set(section);
  }

  toggleSection(section: WorkerAccordionSection, event: Event) {
    event.preventDefault();
    this.activeSection.set(section);
  }

  load() {
    this.loading.set(true);
    this.errorMsg.set('');

    this.programService.getAllApplications().subscribe({
      next: (apps) => {
        const sorted = [...(apps || [])].sort((a, b) => {
          const aTime = a.submissionDate ? new Date(a.submissionDate).getTime() : 0;
          const bTime = b.submissionDate ? new Date(b.submissionDate).getTime() : 0;
          if (bTime !== aTime) return bTime - aTime;
          return (b.id || 0) - (a.id || 0);
        });
        this.allApps.set(sorted);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.errorMsg.set('Unable to load applications right now. Try refresh.');
      }
    });
  }

  filteredProgramApps(): ProgramApplication[] {
    const search = this.searchText.trim().toLowerCase();

    return this.allApps().filter(app => {
      const status = app.status || '';

      if (this.queueFilter() === 'PENDING_ONLY' && !this.isPendingReviewStatus(status)) {
        return false;
      }

      if (this.programFilter !== 'ALL' && app.programType !== this.programFilter) {
        return false;
      }

      if (this.statusFilter !== 'ALL' && status !== this.statusFilter) {
        return false;
      }

      const account = (app.applicant?.accountNumber || '').toLowerCase();

      if (!search) {
        return true;
      }

      const applicantName = `${app.applicant?.firstName || ''} ${app.applicant?.lastName || ''}`.trim().toLowerCase();
      const program = (app.programType || '').toLowerCase();

      return applicantName.includes(search) || account.includes(search) || program.includes(search);
    });
  }

  filteredAccountApps(): ProgramApplication[] {
    const accountSearch = this.accountSearchText.trim().toLowerCase();
    if (!accountSearch) {
      return [];
    }

    return this.allApps().filter(app => {
      const account = (app.applicant?.accountNumber || '').toLowerCase();
      return account.includes(accountSearch);
    });
  }

  clearAccountSearch() {
    this.accountSearchText = '';
  }

  pendingReviewCount() {
    return this.allApps().filter(app => this.isPendingReviewStatus(app.status)).length;
  }

  rejectedCount() {
    return this.allApps().filter(app => this.isRejectedStatus(app.status)).length;
  }

  statusChartItems(): StatusChartItem[] {
    const totalApproved = this.allApps().filter(app => this.statusBucketFor(app.status) === 'approved').length;
    const totalReview = this.allApps().filter(app => this.statusBucketFor(app.status) === 'review').length;
    const totalRejected = this.allApps().filter(app => this.statusBucketFor(app.status) === 'rejected').length;

    return [
      { label: 'Approved', count: totalApproved, color: this.statusColors.approved },
      { label: 'Pending Review', count: totalReview, color: this.statusColors.review },
      { label: 'Rejected', count: totalRejected, color: this.statusColors.rejected }
    ];
  }

  statusDonutGradient(): string {
    const total = this.allApps().length;
    if (!total) {
      return 'conic-gradient(#cbd5e1 0 100%)';
    }

    const items = this.statusChartItems();
    let cursor = 0;
    const segments: string[] = [];

    for (const item of items) {
      const percent = (item.count / total) * 100;
      const next = cursor + percent;
      segments.push(`${item.color} ${cursor}% ${next}%`);
      cursor = next;
    }

    if (cursor < 100) {
      segments.push(`#e2e8f0 ${cursor}% 100%`);
    }

    return `conic-gradient(${segments.join(', ')})`;
  }

  programChartItems(): ProgramChartItem[] {
    const rows: ProgramChartItem[] = [
      this.buildProgramRow('FOODASSISTANCE', 'Food Assistance'),
      this.buildProgramRow('HEALTHCARE', 'Health Care'),
      this.buildProgramRow('TRAVELSUPPORT', 'Student Travel'),
      this.buildProgramRow('LICENSE', "Driver's License")
    ];

    const maxCount = Math.max(1, ...rows.map(row => row.count));
    return rows.map(row => ({
      ...row,
      percent: row.count === 0 ? 0 : Math.max(8, Math.round((row.count / maxCount) * 100))
    }));
  }

  canApprove(status?: string): boolean {
    return (status || '') !== 'APPROVED';
  }

  canReject(status?: string): boolean {
    return !this.isRejectedStatus(status);
  }

  private isPendingReviewStatus(status?: string): boolean {
    return this.pendingReviewStatuses.has(status || '');
  }

  private isRejectedStatus(status?: string): boolean {
    return (status || '').startsWith('REJECTED');
  }

  statusLabel(status?: string): string {
    if (!status) return 'Unknown';
    if (status === 'PENDING_REVIEW') return 'Pending Review';
    if (status === 'UNDER_REVIEW') return 'Under Review';
    if (status === 'ADDITIONAL_INFO_REQUIRED') return 'Need More Info';
    if (status === 'REJECTED_UNDERAGE') return 'Rejected';
    return status.replaceAll('_', ' ');
  }

  statusClass(status?: string): string {
    if ((status || '') === 'APPROVED') return 'approved';
    if (this.isPendingReviewStatus(status)) return 'review';
    if (this.isRejectedStatus(status)) return 'rejected';
    return 'pending';
  }

  formatDate(dateText?: string): string {
    if (!dateText) return 'N/A';
    const parsed = new Date(dateText);
    if (Number.isNaN(parsed.getTime())) return 'N/A';
    return parsed.toLocaleString();
  }

  formatDateOnly(dateText?: string): string {
    if (!dateText) return 'N/A';
    const parsed = new Date(dateText);
    if (Number.isNaN(parsed.getTime())) return 'N/A';
    return parsed.toLocaleDateString();
  }

  formatCurrency(value?: unknown): string {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return 'N/A';
    return `$${numeric.toLocaleString()}`;
  }

  yesNo(value?: unknown): string {
    return value === true ? 'Yes' : 'No';
  }

  workerDisplayName(): string {
    return this.authService.userName || 'Supervisor Worker';
  }

  loadChatRooms() {
    this.chatRoomsLoading.set(true);
    this.chatRoomsError.set('');

    this.chatService.getWorkerRooms(false, this.workerDisplayName()).subscribe({
      next: rooms => {
        const sorted = [...(rooms || [])].sort((a, b) => {
          const aWaiting = a.waitingForWorker ? 1 : 0;
          const bWaiting = b.waitingForWorker ? 1 : 0;
          if (aWaiting !== bWaiting) return bWaiting - aWaiting;
          const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
          const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
          return bTime - aTime;
        });

        this.chatRooms.set(sorted);
        this.chatRoomsLoading.set(false);

        if (this.activeWorkerRoomId() && !sorted.some(room => room.roomId === this.activeWorkerRoomId())) {
          this.activeWorkerRoomId.set('');
        }
      },
      error: () => {
        this.chatRoomsLoading.set(false);
        this.chatRoomsError.set('Unable to load chat queue right now.');
      }
    });
  }

  waitingChatRooms(): ChatRoomSummary[] {
    return this.chatRooms().filter(room => !!room.waitingForWorker);
  }

  assignedChatRooms(): ChatRoomSummary[] {
    const workerName = this.workerDisplayName().trim().toLowerCase();
    return this.chatRooms().filter(room => {
      if (room.waitingForWorker) return false;
      return (room.assignedWorker || '').trim().toLowerCase() === workerName;
    });
  }

  activeChatRoom(): ChatRoomSummary | null {
    const activeRoomId = this.activeWorkerRoomId();
    if (!activeRoomId) return null;
    return this.assignedChatRooms().find(room => room.roomId === activeRoomId) || null;
  }

  joinChatRoom(room: ChatRoomSummary) {
    this.chatRoomsError.set('');

    this.chatService.joinRoomAsWorker(room.roomId, this.workerDisplayName()).subscribe({
      next: summary => {
        this.activeWorkerRoomId.set(summary.roomId);
        this.loadChatRooms();
        window.dispatchEvent(new Event('citizenconnect-open-chat'));
      },
      error: (errorResponse) => {
        if (errorResponse?.status === 409) {
          this.chatRoomsError.set('This room was assigned to another supervisor.');
          this.loadChatRooms();
          return;
        }
        this.chatRoomsError.set('Unable to join this chat right now.');
      }
    });
  }

  openAssignedRoom(room: ChatRoomSummary) {
    this.activeWorkerRoomId.set(room.roomId);
    window.dispatchEvent(new Event('citizenconnect-open-chat'));
  }

  endChatRoom(room: ChatRoomSummary) {
    const roomLabel = room.applicantName || room.applicantAccountId || room.roomId;
    const shouldEnd = window.confirm(`End chat with ${roomLabel}?`);
    if (!shouldEnd) return;

    this.chatRoomsError.set('');
    this.chatService.endRoomAsWorker(room.roomId, this.workerDisplayName()).subscribe({
      next: () => {
        if (this.activeWorkerRoomId() === room.roomId) {
          this.activeWorkerRoomId.set('');
        }
        this.loadChatRooms();
      },
      error: (errorResponse) => {
        if (errorResponse?.status === 409) {
          this.chatRoomsError.set('This chat is assigned to another supervisor.');
          this.loadChatRooms();
          return;
        }
        this.chatRoomsError.set('Unable to end this chat right now.');
      }
    });
  }

  formatChatTime(timestamp?: string): string {
    if (!timestamp) return 'No messages yet';
    const parsed = new Date(timestamp);
    if (Number.isNaN(parsed.getTime())) return 'No messages yet';
    return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  loadAuditLogs() {
    this.auditLoading.set(true);
    this.auditError.set('');

    this.programService.getAuditLogs(this.auditAccountFilter, 120).subscribe({
      next: logs => {
        this.auditLogs.set(logs || []);
        this.auditLoading.set(false);
      },
      error: () => {
        this.auditLoading.set(false);
        this.auditError.set('Unable to load audit logs right now.');
      }
    });
  }

  clearAuditFilter() {
    this.auditAccountFilter = '';
    this.loadAuditLogs();
  }

  labelAuditEvent(eventType?: string): string {
    const value = (eventType || 'UNKNOWN').replaceAll('_', ' ').trim();
    if (!value) return 'Unknown';
    return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
  }

  labelAuditContext(entry: AuditLogEntry): string {
    const parts: string[] = [];
    if (entry.programType) {
      parts.push(this.programLabel(entry.programType));
    }
    if (entry.applicationId != null) {
      parts.push(`App #${entry.applicationId}`);
    }
    if (entry.roomId) {
      parts.push(`Room ${entry.roomId}`);
    }
    if (parts.length === 0) return 'General';
    return parts.join(' | ');
  }

  viewApplication(app: ProgramApplication) {
    this.selectedApplication.set(app);
  }

  closeApplicationView() {
    this.selectedApplication.set(null);
  }

  openRulesCatalog() {
    this.selectedRulesApp.set(null);
    this.rulesModalOpen.set(true);
    this.loadRulesMetadata();
  }

  openRulesFlowForApp(app: ProgramApplication) {
    this.selectedRulesApp.set(app);
    this.selectedRulesProgram.set(app.programType || 'FOODASSISTANCE');
    this.rulesModalOpen.set(true);
    this.loadRulesMetadata();
  }

  closeRulesModal() {
    this.rulesModalOpen.set(false);
    this.rulesError.set('');
  }

  selectedProgramFlow(): ProgramRuleFlow | null {
    const programType = this.selectedRulesProgram();
    return this.ruleFlows().find(flow => flow.programType === programType) || null;
  }

  selectedRuleFileContent(): string {
    const flow = this.selectedProgramFlow();
    if (!flow) return '';
    return this.ruleFiles().find(file => file.fileName === flow.fileName)?.content || '';
  }

  isMatchedStep(step: RuleStep): boolean {
    const matched = this.selectedMatchedStep();
    return !!matched && matched.ruleName === step.ruleName && matched.outcomeStatus === step.outcomeStatus;
  }

  matchedRuleName(app: ProgramApplication): string {
    return this.selectedMatchedStep(app)?.ruleName || 'No exact rule was captured for this decision.';
  }

  matchedRuleReason(app: ProgramApplication): string {
    const matched = this.selectedMatchedStep(app);
    if (matched) {
      return matched.outcomeSummary || 'This rule produced the final status.';
    }
    return app.flagReason || 'No explicit reason was stored. This should be treated as pending worker review.';
  }

  humanizeCondition(conditionSummary?: string): string {
    const text = (conditionSummary || '').trim();
    if (!text) return 'Condition details were not provided.';
    return text
      .replaceAll(' OR ', ' or ')
      .replaceAll(' + ', ' and ')
      .replaceAll('<=', ' at or below ')
      .replaceAll('>=', ' at or above ')
      .replaceAll('!=', ' does not match ')
      .replaceAll('==', ' equals ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  programLabel(programType: string): string {
    if (programType === 'FOODASSISTANCE') return 'Food Assistance';
    if (programType === 'HEALTHCARE') return 'Health Care';
    if (programType === 'TRAVELSUPPORT') return 'Student Travel';
    if (programType === 'LICENSE') return "Driver's License";
    return programType || 'Unknown Program';
  }

  approve(id: number) {
    this.programService.approveApplication(id).subscribe({
      next: () => this.load(),
      error: () => this.errorMsg.set('Approve action failed. Please retry.')
    });
  }

  reject(id: number) {
    const reason = prompt('Enter rejection reason:');
    if (reason) {
      this.programService.rejectApplication(id, reason).subscribe({
        next: () => this.load(),
        error: () => this.errorMsg.set('Reject action failed. Please retry.')
      });
    }
  }

  viewNotice(id: number) {
    this.programService.downloadNotice(id).subscribe(blob => {
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `notice_${id}.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
    });
  }

  private loadRulesMetadata() {
    if (this.rulesLoading()) return;
    if (this.ruleFlows().length > 0 && this.ruleFiles().length > 0) {
      if (this.selectedRulesApp()?.programType) {
        this.selectedRulesProgram.set(this.selectedRulesApp()!.programType!);
      } else if (!this.selectedRulesProgram()) {
        this.selectedRulesProgram.set(this.ruleFlows()[0]?.programType || 'FOODASSISTANCE');
      }
      return;
    }

    this.rulesLoading.set(true);
    this.rulesError.set('');

    forkJoin({
      flow: this.programService.getRulesFlow(),
      files: this.programService.getRuleFiles()
    }).subscribe({
      next: ({ flow, files }) => {
        this.ruleEngineHook.set(flow?.engineHook || null);
        this.ruleFlows.set(flow?.flows || []);
        this.ruleFiles.set(files || []);

        if (this.selectedRulesApp()?.programType) {
          this.selectedRulesProgram.set(this.selectedRulesApp()!.programType!);
        } else {
          this.selectedRulesProgram.set((flow?.flows || [])[0]?.programType || 'FOODASSISTANCE');
        }
        this.rulesLoading.set(false);
      },
      error: () => {
        this.rulesLoading.set(false);
        this.rulesError.set('Failed to load rule flow metadata from backend.');
      }
    });
  }

  private startAutoRefresh() {
    this.stopAutoRefresh();
    this.refreshTimer = setInterval(() => {
      this.load();
      this.loadChatRooms();
    }, 5000);
  }

  private statusBucketFor(status?: string): StatusBucket {
    const current = status || '';
    if (current === 'APPROVED') return 'approved';
    if (this.isRejectedStatus(current)) return 'rejected';
    return 'review';
  }

  private buildProgramRow(programType: string, label: string): ProgramChartItem {
    const count = this.allApps().filter(app => (app.programType || '') === programType).length;
    return {
      label,
      count,
      percent: 0,
      color: this.programColors[programType] || '#64748b'
    };
  }

  private stopAutoRefresh() {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  private selectedMatchedStep(appOverride?: ProgramApplication | null): RuleStep | null {
    const app = appOverride || this.selectedRulesApp();
    const flow = this.selectedProgramFlow();
    if (!app || !flow || !app.status) return null;

    const normalizedReason = (app.flagReason || '').trim().toLowerCase();
    if (normalizedReason) {
      const byReason = flow.steps.find(step => {
        const candidate = `${step.ruleName} ${step.conditionSummary} ${step.outcomeSummary}`.toLowerCase();
        return candidate.includes(normalizedReason) || normalizedReason.includes(step.outcomeSummary.toLowerCase());
      });
      if (byReason) return byReason;
    }

    return flow.steps.find(step => step.outcomeStatus === app.status) || null;
  }
}
