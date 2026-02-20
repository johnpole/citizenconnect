import { Component, HostListener, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { Applicant } from '../models/applicant';
import { ChatWidgetComponent } from './chat-widget.component';
import {
  FoodAssistanceApplication,
  HealthCareApplication,
  ProgramApplication,
  TravelSupportApplication,
  TechSubsidyApplication
} from '../models/program-application';
import { ApplicantService } from '../services/applicant.service';
import { AuthService } from '../services/auth.service';
import { ProgramService } from '../services/program.service';

type ApplicantField =
  | 'firstName'
  | 'lastName'
  | 'ssn'
  | 'dob'
  | 'address'
  | 'state'
  | 'zipCode'
  | 'country'
  | 'monthlyIncome';

type ProgramRoute = 'food' | 'health' | 'travel' | 'license' | 'tech';
type DrivingAction = 'LEFT' | 'RIGHT';

interface Obstacle {
  id: number;
  lane: number;
  y: number;
}

@Component({
  selector: 'app-client-portal',
  standalone: true,
  imports: [CommonModule, FormsModule, ChatWidgetComponent],
  template: `
    <div class="portal-container">
      <header>
        <h1>My Benefit Portal</h1>
        <p *ngIf="currentApplicant()">
          Welcome, {{ currentApplicant()?.firstName }} {{ currentApplicant()?.lastName }}
          (ID: {{ currentApplicant()?.accountNumber }})
        </p>
        <p *ngIf="!currentApplicant()">Government Assistance Gateway</p>
      </header>

      <section class="profile-tile" *ngIf="currentApplicant() && !editingProfile()">
        <div class="profile-header">
          <h2>Applicant Profile</h2>
          <button type="button" class="secondary small" (click)="startEditProfile()">Quick Edit</button>
        </div>
        <div class="profile-grid">
          <div>
            <label>Name</label>
            <p>{{ currentApplicant()?.firstName }} {{ currentApplicant()?.lastName }}</p>
          </div>
          <div>
            <label>SSN</label>
            <p>{{ maskSsn(currentApplicant()?.ssn) }}</p>
          </div>
          <div>
            <label>Date of Birth</label>
            <p>{{ currentApplicant()?.dob }}</p>
          </div>
          <div>
            <label>Monthly Household Income</label>
            <p>&#36;{{ currentApplicant()?.monthlyIncome ?? 0 }}</p>
          </div>
          <div class="span-2">
            <label>Address</label>
            <p>{{ getFullAddress(currentApplicant()) }}</p>
          </div>
        </div>
      </section>

      <main class="card" *ngIf="!currentApplicant() || editingProfile()">
        <h2>{{ editingProfile() ? 'Edit Applicant Profile' : 'Create Applicant Profile' }} (Step {{ currentProfileStep() }} of 3)</h2>
        
        <div class="step-indicator" role="list" aria-label="Profile setup steps">
          <div role="listitem" [class.active]="currentProfileStep() === 1" [attr.aria-current]="currentProfileStep() === 1 ? 'step' : null">1. Personal</div>
          <div role="listitem" [class.active]="currentProfileStep() === 2" [attr.aria-current]="currentProfileStep() === 2 ? 'step' : null">2. Contact</div>
          <div role="listitem" [class.active]="currentProfileStep() === 3" [attr.aria-current]="currentProfileStep() === 3 ? 'step' : null">3. Income &amp; Status</div>
        </div>

        <form (submit)="saveProfile($event)" novalidate>
          <!-- Step 1 -->
          <div *ngIf="currentProfileStep() === 1">
            <div class="form-row">
              <div class="form-group">
                <label for="firstName">First Name <span class="required-mark" aria-hidden="true">*</span></label>
                <input id="firstName" [(ngModel)]="regForm.firstName" name="firstName" required aria-required="true" aria-describedby="firstName-error" [attr.aria-invalid]="fieldError('firstName') ? 'true' : null" autocomplete="given-name" />
                <small id="firstName-error" class="field-error" role="alert" aria-live="polite" *ngIf="fieldError('firstName')">{{ fieldError('firstName') }}</small>
              </div>
              <div class="form-group">
                <label for="lastName">Last Name <span class="required-mark" aria-hidden="true">*</span></label>
                <input id="lastName" [(ngModel)]="regForm.lastName" name="lastName" required aria-required="true" aria-describedby="lastName-error" [attr.aria-invalid]="fieldError('lastName') ? 'true' : null" autocomplete="family-name" />
                <small id="lastName-error" class="field-error" role="alert" aria-live="polite" *ngIf="fieldError('lastName')">{{ fieldError('lastName') }}</small>
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="ssn">SSN <span class="required-mark" aria-hidden="true">*</span></label>
                <input id="ssn" [(ngModel)]="regForm.ssn" name="ssn" placeholder="123-45-6789" maxlength="11" required aria-required="true" aria-describedby="ssn-error ssn-hint" [attr.aria-invalid]="fieldError('ssn') ? 'true' : null" autocomplete="off" />
                <small id="ssn-hint" class="field-hint">Format: 123-45-6789</small>
                <small id="ssn-error" class="field-error" role="alert" aria-live="polite" *ngIf="fieldError('ssn')">{{ fieldError('ssn') }}</small>
              </div>
              <div class="form-group">
                <label for="dob">Date of Birth <span class="required-mark" aria-hidden="true">*</span></label>
                <input id="dob" type="date" [(ngModel)]="regForm.dob" name="dob" [max]="today" required aria-required="true" aria-describedby="dob-error" [attr.aria-invalid]="fieldError('dob') ? 'true' : null" autocomplete="bday" />
                <small id="dob-error" class="field-error" role="alert" aria-live="polite" *ngIf="fieldError('dob')">{{ fieldError('dob') }}</small>
              </div>
            </div>

            <div *ngIf="errorMsg()" class="error-banner" role="alert" aria-live="assertive">{{ errorMsg() }}</div>

            <div class="action-row">
              <button type="button" (click)="validateAndNextStep(1)">Next Step</button>
              <button type="button" class="secondary" *ngIf="editingProfile()" (click)="cancelEditProfile()">Cancel</button>
            </div>
          </div>

          <!-- Step 2 -->
          <div *ngIf="currentProfileStep() === 2">
            <div class="form-group">
              <label for="address">Street Address <span class="required-mark" aria-hidden="true">*</span></label>
              <input id="address" [(ngModel)]="regForm.address" name="address" required aria-required="true" aria-describedby="address-error" [attr.aria-invalid]="fieldError('address') ? 'true' : null" autocomplete="street-address" />
              <small id="address-error" class="field-error" role="alert" aria-live="polite" *ngIf="fieldError('address')">{{ fieldError('address') }}</small>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="state">State <span class="required-mark" aria-hidden="true">*</span></label>
                <select id="state" [(ngModel)]="regForm.state" name="state" required aria-required="true" aria-describedby="state-error" [attr.aria-invalid]="fieldError('state') ? 'true' : null" autocomplete="address-level1">
                  <option value="">Select state</option>
                  <option *ngFor="let state of stateOptions" [value]="state">{{ state }}</option>
                </select>
                <small id="state-error" class="field-error" role="alert" aria-live="polite" *ngIf="fieldError('state')">{{ fieldError('state') }}</small>
              </div>
              <div class="form-group">
                <label for="zipCode">Zip Code <span class="required-mark" aria-hidden="true">*</span></label>
                <input id="zipCode" [(ngModel)]="regForm.zipCode" name="zipCode" placeholder="12345" required aria-required="true" aria-describedby="zipCode-error zipCode-hint" [attr.aria-invalid]="fieldError('zipCode') ? 'true' : null" autocomplete="postal-code" />
                <small id="zipCode-hint" class="field-hint">Format: 12345 or 12345-6789</small>
                <small id="zipCode-error" class="field-error" role="alert" aria-live="polite" *ngIf="fieldError('zipCode')">{{ fieldError('zipCode') }}</small>
              </div>
              <div class="form-group">
                <label for="country">Country <span class="required-mark" aria-hidden="true">*</span></label>
                <select id="country" [(ngModel)]="regForm.country" name="country" required aria-required="true" aria-describedby="country-error" [attr.aria-invalid]="fieldError('country') ? 'true' : null" autocomplete="country-name">
                  <option value="">Select country</option>
                  <option *ngFor="let country of countryOptions" [value]="country">{{ country }}</option>
                </select>
                <small id="country-error" class="field-error" role="alert" aria-live="polite" *ngIf="fieldError('country')">{{ fieldError('country') }}</small>
              </div>
            </div>

            <div *ngIf="errorMsg()" class="error-banner" role="alert" aria-live="assertive">{{ errorMsg() }}</div>

            <div class="action-row">
              <button type="button" class="secondary" (click)="previousStep()">Back</button>
              <button type="button" (click)="validateAndNextStep(2)">Next Step</button>
            </div>
          </div>

          <!-- Step 3 -->
          <div *ngIf="currentProfileStep() === 3">
            <div class="form-row">
              <div class="form-group">
                <label for="monthlyIncome">Monthly Household Income ($) <span class="required-mark" aria-hidden="true">*</span></label>
                <input
                  id="monthlyIncome"
                  type="number"
                  min="0"
                  step="50"
                  list="income-options"
                  [(ngModel)]="regForm.monthlyIncome"
                  name="monthlyIncome"
                  required
                  aria-required="true"
                  aria-describedby="income-error income-hint"
                  [attr.aria-invalid]="fieldError('monthlyIncome') ? 'true' : null"
                />
                <datalist id="income-options">
                  <option *ngFor="let income of incomeOptions" [value]="income"></option>
                </datalist>
                <small id="income-hint" class="field-hint">Enter 0 if currently no income</small>
                <small id="income-error" class="field-error" role="alert" aria-live="polite" *ngIf="fieldError('monthlyIncome')">{{ fieldError('monthlyIncome') }}</small>
              </div>
            </div>

            <div class="form-group checkbox">
              <label for="isStudent">
                <input id="isStudent" type="checkbox" [(ngModel)]="regForm.isStudent" name="isStudent" />
                I am currently enrolled as a student
              </label>
            </div>

            <div *ngIf="errorMsg()" class="error-banner" role="alert" aria-live="assertive">{{ errorMsg() }}</div>

            <div class="action-row">
              <button type="button" class="secondary" (click)="previousStep()">Back</button>
              <button type="submit" [disabled]="submitting()">
                {{
                  submitting()
                    ? (editingProfile() ? 'Saving...' : 'Creating...')
                    : (editingProfile() ? 'Save Changes' : 'Create Profile')
                }}
              </button>
            </div>
          </div>
        </form>
      </main>

      <section *ngIf="currentApplicant() && !editingProfile() && !activeProgram()" class="support-banner">
        <div>
          <h3>Need help with your application?</h3>
          <p>Connect with an available worker in real time. Chat history is saved automatically.</p>
        </div>
        <button type="button" class="secondary" (click)="openChatNow()">Chat Now</button>
      </section>

      <div *ngIf="currentApplicant() && !editingProfile() && !activeProgram()" class="programs-grid">
        <article class="program-card">
          <h3>Food Assistance</h3>
          <p>Household nutrition support based on income and household composition.</p>
          <div class="tile-status" *ngIf="currentProgramApp('food') as app; else foodNotApplied">
            <span class="status-badge" [class]="statusClass(app.status)">{{ statusLabel(app.status) }}</span>
            <small>{{ statusSummary(app.status) }}</small>
          </div>
          <ng-template #foodNotApplied>
            <small class="not-applied">No application yet.</small>
          </ng-template>
          <div class="tile-actions">
            <button (click)="openProgramPage('food')">{{ primaryActionLabel('food') }}</button>
            <button class="secondary" *ngIf="currentProgramApp('food')" (click)="downloadNoticeByProgram('food')">View Notice</button>
          </div>
        </article>

        <article class="program-card">
          <h3>Health Care</h3>
          <p>Eligibility checks based on family needs, risk factors, and monthly income.</p>
          <div class="tile-status" *ngIf="currentProgramApp('health') as app; else healthNotApplied">
            <span class="status-badge" [class]="statusClass(app.status)">{{ statusLabel(app.status) }}</span>
            <small>{{ statusSummary(app.status) }}</small>
          </div>
          <ng-template #healthNotApplied>
            <small class="not-applied">No application yet.</small>
          </ng-template>
          <div class="tile-actions">
            <button (click)="openProgramPage('health')">{{ primaryActionLabel('health') }}</button>
            <button class="secondary" *ngIf="currentProgramApp('health')" (click)="downloadNoticeByProgram('health')">View Notice</button>
          </div>
        </article>

        <article class="program-card">
          <h3>Student Travel</h3>
          <p>Transit support for verified enrolled students with institution details.</p>
          <div class="tile-status" *ngIf="currentProgramApp('travel') as app; else travelNotApplied">
            <span class="status-badge" [class]="statusClass(app.status)">{{ statusLabel(app.status) }}</span>
            <small>{{ statusSummary(app.status) }}</small>
          </div>
          <ng-template #travelNotApplied>
            <small class="not-applied">No application yet.</small>
          </ng-template>
          <div class="tile-actions">
            <button (click)="openProgramPage('travel')">{{ primaryActionLabel('travel') }}</button>
            <button class="secondary" *ngIf="currentProgramApp('travel')" (click)="downloadNoticeByProgram('travel')">View Notice</button>
          </div>
        </article>

        <article class="program-card">
          <h3>Driver's License</h3>
          <p>Complete safety quiz + mini driving game before submitting license request.</p>
          <div class="tile-status" *ngIf="currentProgramApp('license') as app; else licenseNotApplied">
            <span class="status-badge" [class]="statusClass(app.status)">{{ statusLabel(app.status) }}</span>
            <small>{{ statusSummary(app.status) }}</small>
          </div>
          <ng-template #licenseNotApplied>
            <small class="not-applied">No application yet.</small>
          </ng-template>
          <div class="tile-actions">
            <button (click)="openProgramPage('license')">{{ primaryActionLabel('license') }}</button>
            <button class="secondary" *ngIf="currentProgramApp('license')" (click)="downloadNoticeByProgram('license')">View Notice</button>
          </div>
        </article>

        <article class="program-card">
          <h3>Tech Subsidy</h3>
          <p>Workspace subvention for NY State Tech talent (Developers, Engineers, Founders).</p>
          <div class="tile-status" *ngIf="currentProgramApp('tech') as app; else techNotApplied">
            <span class="status-badge" [class]="statusClass(app.status)">{{ statusLabel(app.status) }}</span>
            <small>{{ statusSummary(app.status) }}</small>
          </div>
          <ng-template #techNotApplied>
            <small class="not-applied">No application yet.</small>
          </ng-template>
          <div class="tile-actions">
            <button (click)="openProgramPage('tech')">{{ primaryActionLabel('tech') }}</button>
            <button class="secondary" *ngIf="currentProgramApp('tech')" (click)="downloadNoticeByProgram('tech')">View Notice</button>
          </div>
        </article>
      </div>

      <section *ngIf="currentApplicant() && !editingProfile() && activeProgram() as program" class="program-page">
        <div class="program-page-header">
          <button type="button" class="secondary" (click)="backToDashboard()">Back to Dashboard</button>
          <h2>{{ programTitle(program) }} Application</h2>
        </div>

        <div class="program-status" *ngIf="currentProgramApp(program) as app">
          <span class="status-badge" [class]="statusClass(app.status)">{{ statusLabel(app.status) }}</span>
          <p>{{ statusSummary(app.status) }}</p>
          <small *ngIf="app.flagReason">{{ app.flagReason }}</small>
        </div>

        <div class="approved-panel" *ngIf="isProgramApproved(program)">
          <h3>Application already approved</h3>
          <p>You can view your notice or go back to apply for other programs.</p>
          <button type="button" class="secondary" (click)="downloadNoticeByProgram(program)">Download Notice</button>
        </div>

        <div class="pending-panel" *ngIf="isProgramAwaitingDecision(program)">
          <h3>Application is under review</h3>
          <p>Your request is already submitted. You can check again later for final decision.</p>
        </div>

        <div *ngIf="program === 'food' && canShowProgramForm('food')" class="program-form" aria-label="Food Assistance application form">
          <p class="required-note"><span class="required-mark" aria-hidden="true">*</span> Required fields</p>
          <div class="form-group">
            <label for="foodHouseholdSize">Household Size <span class="required-mark" aria-hidden="true">*</span></label>
            <input id="foodHouseholdSize" type="number" min="1" [(ngModel)]="foodForm.householdSize" name="foodHouseholdSize" required aria-required="true" />
          </div>
          <div class="form-group">
            <label for="foodIncome">Current Monthly Income ($) <span class="required-mark" aria-hidden="true">*</span></label>
            <input id="foodIncome" type="number" min="0" [(ngModel)]="foodForm.reportedMonthlyIncome" name="foodIncome" required aria-required="true" />
          </div>
          <div class="form-group checkbox">
            <label for="foodPriorDenial"><input id="foodPriorDenial" type="checkbox" [(ngModel)]="foodForm.hadPriorBenefitDenial" name="foodPriorDenial" /> Prior benefit denial</label>
          </div>
          <div class="form-group checkbox">
            <label for="foodOtherAid"><input id="foodOtherAid" type="checkbox" [(ngModel)]="foodForm.receivesOtherAidPrograms" name="foodOtherAid" /> Receiving other aid programs</label>
          </div>
          <div class="form-group checkbox">
            <label for="foodDependents"><input id="foodDependents" type="checkbox" [(ngModel)]="foodForm.hasDependentChildren" name="foodDependents" /> Dependent children in household</label>
          </div>
          <small class="program-error" role="alert" aria-live="assertive" *ngIf="foodError()">{{ foodError() }}</small>
          <button (click)="applyFood()">{{ currentProgramApp('food') ? 'Reapply Now' : 'Apply Now' }}</button>
        </div>

        <div *ngIf="program === 'health' && canShowProgramForm('health')" class="program-form" aria-label="Health Care application form">
          <p class="required-note"><span class="required-mark" aria-hidden="true">*</span> Required fields</p>
          <div class="form-group">
            <label for="healthGender">Gender <span class="required-mark" aria-hidden="true">*</span></label>
            <select id="healthGender" [(ngModel)]="healthForm.gender" name="healthGender" required aria-required="true">
              <option value="">Select</option>
              <option value="FEMALE">Female</option>
              <option value="MALE">Male</option>
              <option value="NON_BINARY">Non-binary</option>
              <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
            </select>
          </div>
          <div class="form-group">
            <label for="healthEmployment">Employment Status <span class="required-mark" aria-hidden="true">*</span></label>
            <select id="healthEmployment" [(ngModel)]="healthForm.employmentStatus" name="healthEmployment" required aria-required="true">
              <option value="EMPLOYED">Employed</option>
              <option value="UNEMPLOYED">Unemployed</option>
              <option value="RETIRED">Retired</option>
            </select>
          </div>
          <div class="form-group checkbox">
            <label for="healthPregnant"><input id="healthPregnant" type="checkbox" [(ngModel)]="healthForm.pregnant" name="healthPregnant" /> Pregnant</label>
          </div>
          <div class="form-group checkbox">
            <label for="healthMinor"><input id="healthMinor" type="checkbox" [(ngModel)]="healthForm.minorInHousehold" name="healthMinor" /> Minor in household</label>
          </div>
          <div class="form-group checkbox">
            <label for="healthPreExisting"><input id="healthPreExisting" type="checkbox" [(ngModel)]="healthForm.hasPreExistingConditions" name="healthPreExisting" /> Pre-existing conditions</label>
          </div>
          <div class="form-group checkbox">
            <label for="healthDisability"><input id="healthDisability" type="checkbox" [(ngModel)]="healthForm.hasDisability" name="healthDisability" /> Disability support needed</label>
          </div>
          <div class="form-group checkbox">
            <label for="healthVeteran"><input id="healthVeteran" type="checkbox" [(ngModel)]="healthForm.veteran" name="healthVeteran" /> Veteran</label>
          </div>
          <small class="program-error" role="alert" aria-live="assertive" *ngIf="healthError()">{{ healthError() }}</small>
          <button (click)="applyHealth()">{{ currentProgramApp('health') ? 'Reapply Now' : 'Apply Now' }}</button>
        </div>

        <div *ngIf="program === 'travel' && canShowProgramForm('travel')" class="program-form" aria-label="Student Travel application form">
          <p class="required-note"><span class="required-mark" aria-hidden="true">*</span> Required fields</p>
          <div class="form-group checkbox">
            <label for="travelFullTime"><input id="travelFullTime" type="checkbox" [(ngModel)]="travelForm.fullTimeStudent" name="travelFullTime" /> Full-time student</label>
          </div>
          <div class="form-group">
            <label for="travelSchoolName">College / University <span class="required-mark" aria-hidden="true">*</span></label>
            <input id="travelSchoolName" [(ngModel)]="travelForm.schoolName" name="travelSchoolName" required aria-required="true" />
          </div>
          <div class="form-group">
            <label for="travelStudentId">Student ID <span class="required-mark" aria-hidden="true">*</span></label>
            <input id="travelStudentId" [(ngModel)]="travelForm.studentId" name="travelStudentId" required aria-required="true" />
          </div>
          <div class="form-group">
            <label for="travelMajor">Major</label>
            <input id="travelMajor" [(ngModel)]="travelForm.major" name="travelMajor" />
          </div>
          <div class="form-group">
            <label for="travelEnrollmentDate">Enrollment Date <span class="required-mark" aria-hidden="true">*</span></label>
            <input id="travelEnrollmentDate" type="date" [(ngModel)]="travelForm.enrollmentDate" name="travelEnrollmentDate" required aria-required="true" />
          </div>
          <small class="program-error" role="alert" aria-live="assertive" *ngIf="travelError()">{{ travelError() }}</small>
          <button (click)="applyTravel()">{{ currentProgramApp('travel') ? 'Reapply Now' : 'Apply Now' }}</button>
        </div>

        <div *ngIf="program === 'tech' && canShowProgramForm('tech')" class="program-form" aria-label="Tech Subsidy application form">
          <p class="required-note"><span class="required-mark" aria-hidden="true">*</span> Required fields</p>
          <div class="form-group">
            <label for="techOccupation">Tech Occupation <span class="required-mark" aria-hidden="true">*</span></label>
            <select id="techOccupation" [(ngModel)]="techForm.techOccupation" name="techOccupation" required aria-required="true">
              <option value="">Select an occupation</option>
              <option value="Software Developer">Software Developer</option>
              <option value="Data Engineer">Data Engineer</option>
              <option value="Tech Founder">Tech Founder</option>
              <option value="Systems Administrator">Systems Administrator</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div class="form-group">
            <label for="techGithubUrl">GitHub URL (or relevant Tech Portfolio) <span class="required-mark" aria-hidden="true">*</span></label>
            <input id="techGithubUrl" [(ngModel)]="techForm.githubUrl" type="url" name="techGithubUrl" placeholder="https://github.com/..." required aria-required="true" />
          </div>
          <small class="program-error" role="alert" aria-live="assertive" *ngIf="techError()">{{ techError() }}</small>
          <button (click)="applyTech()">{{ currentProgramApp('tech') ? 'Reapply Now' : 'Apply Now' }}</button>
        </div>

        <div *ngIf="program === 'license' && canShowProgramForm('license')" class="program-form" aria-label="Driver's License application form">
          <p class="required-note"><span class="required-mark" aria-hidden="true">*</span> Required fields</p>
          <fieldset class="quiz-fieldset">
            <legend>Safety Quiz <span class="required-mark" aria-hidden="true">*</span> — answer all three questions</legend>
            <div class="quiz-block">
              <label for="licenseQuizQ1">1) At a 4-way stop, who has right of way? <span class="required-mark" aria-hidden="true">*</span></label>
              <select id="licenseQuizQ1" [(ngModel)]="licenseQuiz.q1" name="licenseQuizQ1" required aria-required="true">
                <option value="">Select an answer</option>
                <option value="first_arrival">Vehicle that arrived first</option>
                <option value="largest_vehicle">Largest vehicle</option>
                <option value="fastest_vehicle">Fastest vehicle</option>
              </select>
            </div>
            <div class="quiz-block">
              <label for="licenseQuizQ2">2) What should you do for a stopped school bus with red flashing lights? <span class="required-mark" aria-hidden="true">*</span></label>
              <select id="licenseQuizQ2" [(ngModel)]="licenseQuiz.q2" name="licenseQuizQ2" required aria-required="true">
                <option value="">Select an answer</option>
                <option value="stop">Stop until lights stop flashing</option>
                <option value="slow_pass">Slow down and pass carefully</option>
                <option value="honk_then_pass">Honk, then pass</option>
              </select>
            </div>
            <div class="quiz-block">
              <label for="licenseQuizQ3">3) On a wet road, safe driving requires: <span class="required-mark" aria-hidden="true">*</span></label>
              <select id="licenseQuizQ3" [(ngModel)]="licenseQuiz.q3" name="licenseQuizQ3" required aria-required="true">
                <option value="">Select an answer</option>
                <option value="more_distance">Increase following distance</option>
                <option value="hard_brake">Brake hard at every turn</option>
                <option value="higher_speed">Drive faster than normal</option>
              </select>
            </div>
          </fieldset>

          <div class="game-card">
            <div class="game-header">
              <h3>15-Second Mini Driving Game</h3>
              <button
                type="button"
                class="secondary small"
                [disabled]="licenseGameRunning() || licenseGamePassed() || isLicenseRetakeLimitReached()"
                (click)="startLicenseGame()">
                {{ licenseGameButtonLabel() }}
              </button>
            </div>
            <p class="mini-help">Use left/right buttons or arrow keys to avoid red cars.</p>
            <div class="game-stats">
              <span>Time: {{ licenseGameTimeLeft() }}s</span>
              <span>Score: {{ licenseGameScore() }}</span>
              <span>Attempts: {{ licenseGameAttempts() }}/{{ maxLicenseRetakes }}</span>
            </div>
            <div class="road">
              <div class="lane-divider lane-left"></div>
              <div class="lane-divider lane-right"></div>
              <div class="car player" [style.left.px]="laneToLeftPx(licenseGameLane())" [style.top.px]="playerCarTopPx"></div>
              <div
                class="car obstacle"
                *ngFor="let obstacle of licenseGameObstacles()"
                [style.left.px]="laneToLeftPx(obstacle.lane)"
                [style.top.px]="obstacle.y">
              </div>
            </div>
            <div class="game-controls">
              <button type="button" class="secondary" [disabled]="!licenseGameRunning()" (click)="moveCar('LEFT')">Left</button>
              <button type="button" class="secondary" [disabled]="!licenseGameRunning()" (click)="moveCar('RIGHT')">Right</button>
            </div>
            <small class="game-success" role="status" aria-live="polite" *ngIf="licenseGamePassed()">You have passed your driving test.</small>
            <small class="program-error" role="alert" aria-live="assertive" *ngIf="licenseGameCompleted() && !licenseGamePassed() && !isLicenseRetakeLimitReached()">
              Driving test not passed. {{ licenseRetakesRemaining() }} attempt(s) left.
            </small>
            <small class="program-error" role="alert" aria-live="assertive" *ngIf="isLicenseRetakeLimitReached() && !licenseGamePassed()">
              You used all 3 attempts. Please apply again after 3 months.
            </small>
          </div>

          <small class="program-error" role="alert" aria-live="assertive" *ngIf="licenseError()">{{ licenseError() }}</small>
          <button [disabled]="isLicenseRetakeLimitReached() && !licenseGamePassed()" (click)="applyLicense()">
            {{ currentProgramApp('license') ? 'Reapply Now' : 'Apply Now' }}
          </button>
        </div>
      </section>

      <app-chat-widget
        *ngIf="currentApplicant()"
        [role]="'CLIENT'"
        [displayName]="chatDisplayName()"
        [clientAccountId]="chatAccountId()"
        [roomId]="chatRoomId()"
        [title]="'Client Support Chat'">
      </app-chat-widget>
    </div>
  `,
  styles: [`
    .portal-container {
      max-width: 1180px;
      margin: 24px auto;
      padding: 16px;
      font-family: 'Inter', sans-serif;
    }

    header {
      text-align: center;
      margin-bottom: 20px;
    }

    h1 {
      margin: 0;
      color: #2563eb;
      font-size: clamp(1.9rem, 3vw, 2.35rem);
    }

    .step-indicator {
      display: flex;
      gap: 12px;
      margin-bottom: 20px;
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 12px;
    }

    .step-indicator > div {
      font-size: 0.85rem;
      font-weight: 600;
      color: #94a3b8;
    }

    .step-indicator > div.active {
      color: #2563eb;
    }

    p {
      margin: 6px 0 0 0;
      color: #64748b;
    }

    .profile-tile,
    .card,
    .support-banner,
    .program-page {
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      box-shadow: 0 3px 10px rgba(0, 0, 0, 0.05);
      padding: 16px;
      margin-bottom: 16px;
    }

    .profile-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      margin-bottom: 12px;
    }

    .profile-header h2 {
      margin: 0;
      color: #1f2937;
      font-size: 1.2rem;
    }

    .profile-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }

    .profile-grid label {
      display: block;
      font-size: 0.78rem;
      font-weight: 700;
      text-transform: uppercase;
      color: #6b7280;
      margin-bottom: 2px;
    }

    .profile-grid p {
      margin: 0;
      color: #111827;
      font-size: 0.95rem;
    }

    .span-2 {
      grid-column: span 2;
    }

    .support-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      background: linear-gradient(120deg, #f5f9ff 0%, #ecf5ff 100%);
    }

    .support-banner h3 {
      margin: 0 0 4px 0;
      color: #1d4ed8;
      font-size: 1rem;
    }

    .support-banner p {
      margin: 0;
      font-size: 0.88rem;
    }

    .programs-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 14px;
    }

    .program-card {
      border: 1px solid #dbe3ef;
      border-radius: 12px;
      padding: 14px;
      background: #fff;
      min-height: 260px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .program-card h3 {
      margin: 0 0 8px 0;
      color: #1f2937;
      font-size: 1.05rem;
    }

    .program-card p {
      margin: 0 0 8px 0;
      font-size: 0.9rem;
      color: #6b7280;
    }

    .tile-status {
      margin: 8px 0;
    }

    .tile-status small {
      display: block;
      margin-top: 4px;
      color: #475569;
      font-size: 0.8rem;
    }

    .not-applied {
      color: #64748b;
      font-size: 0.82rem;
    }

    .tile-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }

    .program-page-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 12px;
    }

    .program-page-header h2 {
      margin: 0;
      color: #1f2937;
      font-size: 1.15rem;
      text-align: right;
    }

    .program-status {
      border: 1px solid #dbeafe;
      background: #f8fbff;
      border-radius: 10px;
      padding: 10px;
      margin-bottom: 12px;
    }

    .program-status p {
      margin: 6px 0 2px 0;
      color: #334155;
      font-size: 0.9rem;
    }

    .program-status small {
      color: #64748b;
      font-size: 0.82rem;
    }

    .approved-panel {
      border: 1px solid #bbf7d0;
      background: #f0fdf4;
      border-radius: 10px;
      padding: 12px;
      margin-bottom: 12px;
    }

    .approved-panel h3 {
      margin: 0 0 4px 0;
      color: #166534;
      font-size: 1rem;
    }

    .approved-panel p {
      margin: 0 0 10px 0;
      color: #166534;
      font-size: 0.88rem;
    }

    .pending-panel {
      border: 1px solid #fcd34d;
      background: #fffbeb;
      border-radius: 10px;
      padding: 12px;
      margin-bottom: 12px;
    }

    .pending-panel h3 {
      margin: 0 0 4px 0;
      color: #92400e;
      font-size: 1rem;
    }

    .pending-panel p {
      margin: 0;
      color: #92400e;
      font-size: 0.88rem;
    }

    .program-form {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px;
      background: #fafcff;
    }

    .form-group {
      margin-bottom: 10px;
    }

    .form-row {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }

    label {
      display: block;
      margin-bottom: 5px;
      color: #374151;
      font-size: 0.86rem;
      font-weight: 600;
    }

    input,
    select {
      width: 100%;
      padding: 9px;
      border: 1px solid #cbd5e0;
      border-radius: 8px;
      font-size: 0.92rem;
      box-sizing: border-box;
      background: #fff;
    }

    input:focus,
    select:focus {
      outline: none;
      border-color: #3b82f6;
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.16);
    }

    .checkbox label {
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
    }

    .checkbox input {
      width: auto;
      margin: 0;
    }

    .required-mark {
      color: #b91c1c;
      margin-left: 2px;
      font-weight: 700;
    }

    .required-note {
      margin: 0 0 10px 0;
      font-size: 0.8rem;
      color: #6b7280;
    }

    .field-hint {
      display: block;
      margin-top: 3px;
      font-size: 0.76rem;
      color: #6b7280;
    }

    .field-error,
    .program-error {
      color: #b91c1c;
      font-size: 0.78rem;
      display: block;
      margin-top: 4px;
    }

    input[aria-invalid='true'],
    select[aria-invalid='true'] {
      border-color: #b91c1c;
      box-shadow: 0 0 0 3px rgba(185, 28, 28, 0.12);
    }

    .quiz-fieldset {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 12px;
      margin-bottom: 10px;
    }

    .quiz-fieldset legend {
      font-size: 0.88rem;
      font-weight: 700;
      color: #374151;
      padding: 0 4px;
    }

    .game-success {
      color: #166534;
      font-size: 0.8rem;
      display: block;
      margin-top: 4px;
      font-weight: 600;
    }

    .error-banner {
      margin-bottom: 10px;
      border: 1px solid #fecaca;
      background: #fef2f2;
      color: #b91c1c;
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 0.88rem;
    }

    .action-row {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }

    .quiz-block {
      margin-bottom: 10px;
    }

    .game-card {
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #fff;
      padding: 10px;
      margin: 10px 0;
    }

    .game-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      margin-bottom: 6px;
    }

    .game-header h3 {
      margin: 0;
      color: #1e293b;
      font-size: 0.95rem;
    }

    .mini-help {
      margin: 0 0 8px 0;
      font-size: 0.82rem;
      color: #64748b;
    }

    .game-stats {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      font-size: 0.8rem;
      color: #334155;
      margin-bottom: 8px;
    }

    .road {
      position: relative;
      width: 262px;
      height: 340px;
      margin: 0 auto 10px auto;
      border-radius: 10px;
      overflow: hidden;
      background: linear-gradient(180deg, #475569 0%, #334155 100%);
      border: 2px solid #1e293b;
    }

    .lane-divider {
      position: absolute;
      top: 0;
      width: 2px;
      height: 100%;
      border-left: 2px dashed rgba(255, 255, 255, 0.6);
    }

    .lane-left {
      left: 86px;
    }

    .lane-right {
      left: 174px;
    }

    .car {
      position: absolute;
      width: 54px;
      height: 36px;
      border-radius: 8px;
    }

    .player {
      background: linear-gradient(120deg, #22c55e 0%, #15803d 100%);
      border: 2px solid #14532d;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.35);
    }

    .obstacle {
      background: linear-gradient(120deg, #f97316 0%, #dc2626 100%);
      border: 2px solid #7f1d1d;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.35);
    }

    .game-controls {
      display: flex;
      gap: 8px;
      justify-content: center;
    }

    button {
      width: 100%;
      padding: 10px;
      border: none;
      border-radius: 8px;
      background: #2563eb;
      color: #fff;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.2s;
    }

    button:hover {
      background: #1d4ed8;
    }

    button:disabled {
      background: #94a3b8;
      cursor: not-allowed;
    }

    button.secondary {
      background: #475569;
      width: auto;
      padding: 8px 12px;
    }

    button.secondary:hover {
      background: #334155;
    }

    button.small {
      min-width: 90px;
      font-size: 0.8rem;
      padding: 7px 10px;
    }

    .status-badge {
      display: inline-block;
      border-radius: 999px;
      padding: 5px 10px;
      font-size: 0.76rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.4px;
    }

    .approved {
      background: #dcfce7;
      color: #15803d;
      border: 1px solid #86efac;
    }

    .pending {
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fcd34d;
    }

    .failed {
      background: #fee2e2;
      color: #991b1b;
      border: 1px solid #fca5a5;
    }

    @media (max-width: 900px) {
      .profile-grid,
      .form-row {
        grid-template-columns: 1fr;
      }

      .span-2 {
        grid-column: span 1;
      }

      .support-banner {
        flex-direction: column;
        align-items: flex-start;
      }

      .program-page-header {
        flex-direction: column;
        align-items: flex-start;
      }

      .program-page-header h2 {
        text-align: left;
      }
    }

    @media (max-width: 640px) {
      .portal-container {
        margin: 12px auto;
        padding: 10px;
      }

      .road {
        width: 240px;
      }
    }
  `]
})
export class ClientPortalComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly applicantService = inject(ApplicantService);
  private readonly programService = inject(ProgramService);
  private readonly authService = inject(AuthService);

  private routeSub?: Subscription;
  private readonly legacyApplicantStorageKeys = [
    'citizenconnect.applicant.id.last',
    'citizenconnect.applicant.id.guest'
  ];

  private readonly programTypeMap: Record<ProgramRoute, string> = {
    food: 'FOODASSISTANCE',
    health: 'HEALTHCARE',
    travel: 'TRAVELSUPPORT',
    license: 'LICENSE',
    tech: 'TECHSUBSIDY'
  };

  readonly maxLicenseRetakes = 3;
  private readonly gameDurationSeconds = 15;
  readonly playerCarTopPx = 286;
  private readonly carHeightPx = 36;
  private readonly roadHeightPx = 340;
  private readonly laneLeftPositions = [14, 102, 190];

  private gameCountdownTimer: ReturnType<typeof setInterval> | null = null;
  private gameTickTimer: ReturnType<typeof setInterval> | null = null;
  private gameSpawnTimer: ReturnType<typeof setInterval> | null = null;
  private applicationsPollTimer: ReturnType<typeof setInterval> | null = null;
  private readonly applicationsPollIntervalMs = 5000;
  private obstacleId = 0;

  currentApplicant = signal<Applicant | null>(null);
  activeProgram = signal<ProgramRoute | null>(null);
  submitting = signal(false);
  errorMsg = signal('');
  editingProfile = signal(false);
  currentProfileStep = signal(1);
  myApplications = signal<ProgramApplication[]>([]);
  formErrors = signal<Partial<Record<ApplicantField, string>>>({});

  foodError = signal('');
  healthError = signal('');
  travelError = signal('');
  licenseError = signal('');
  techError = signal('');

  licenseGameRunning = signal(false);
  licenseGameCompleted = signal(false);
  licenseGamePassed = signal(false);
  licenseGameCollision = signal(false);
  licenseGameTimeLeft = signal(this.gameDurationSeconds);
  licenseGameScore = signal(0);
  licenseGameAttempts = signal(0);
  licenseGameLane = signal(1);
  licenseGameObstacles = signal<Obstacle[]>([]);

  today = new Date().toISOString().slice(0, 10);

  regForm: Applicant = this.buildEmptyForm();

  foodForm = {
    householdSize: 1,
    reportedMonthlyIncome: 0,
    hadPriorBenefitDenial: false,
    receivesOtherAidPrograms: false,
    hasDependentChildren: false
  };

  healthForm = {
    gender: '',
    hasPreExistingConditions: false,
    employmentStatus: 'UNEMPLOYED',
    pregnant: false,
    minorInHousehold: false,
    hasDisability: false,
    veteran: false
  };

  travelForm = {
    schoolName: '',
    studentId: '',
    major: '',
    enrollmentDate: '',
    fullTimeStudent: true
  };

  techForm = {
    githubUrl: '',
    techOccupation: ''
  };

  licenseQuiz = {
    q1: '',
    q2: '',
    q3: ''
  };

  stateOptions = [
    'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
    'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
    'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
    'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
    'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'
  ];

  countryOptions = ['USA', 'Canada', 'Mexico'];
  incomeOptions = [1000, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000];

  ngOnInit() {
    this.authService.checkAuth().subscribe(isAuthenticated => {
      // If a stale OAuth session is present locally but not on backend,
      // clear and force relogin to avoid loading another user's applicant data.
      if (!isAuthenticated && this.authService.userEmail) {
        this.authService.clearLocalAuthOnly();
        this.router.navigate(['/client/login']);
        return;
      }
      this.initializeApplicantContext();
    });

    this.routeSub = this.route.paramMap.subscribe(params => {
      const program = params.get('program');
      if (program && this.isProgramRoute(program)) {
        this.activeProgram.set(program);
      } else {
        this.activeProgram.set(null);
      }

      if (program !== 'license') {
        this.stopLicenseGame();
      }
    });
  }

  ngOnDestroy() {
    this.routeSub?.unsubscribe();
    this.stopLicenseGame();
    this.stopApplicationsPolling();
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent) {
    if (!this.licenseGameRunning()) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.moveCar('LEFT');
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.moveCar('RIGHT');
    }
  }

  fieldError(field: ApplicantField): string {
    return this.formErrors()[field] || '';
  }

  startEditProfile() {
    const applicant = this.currentApplicant();
    if (!applicant) return;

    this.regForm = this.normalizeApplicant(applicant);
    this.editingProfile.set(true);
    this.currentProfileStep.set(1);
    this.formErrors.set({});
    this.errorMsg.set('');
  }

  cancelEditProfile() {
    this.editingProfile.set(false);
    this.currentProfileStep.set(1);
    this.formErrors.set({});
    this.errorMsg.set('');
    this.regForm = this.buildEmptyForm();
    this.prefillNamesFromAuth();
  }

  saveProfile(event: Event) {
    event.preventDefault();
    this.errorMsg.set('');

    if (!this.validateProfileForm(3) || !this.validateProfileForm()) {
      this.errorMsg.set('Please fix the highlighted fields.');
      return;
    }

    this.submitting.set(true);

    const payload = this.normalizeApplicant(this.regForm);
    const current = this.currentApplicant();
    if (current?.id && this.editingProfile()) {
      this.applicantService.updateApplicant(current.id, payload).subscribe({
        next: app => this.persistApplicant(app),
        error: () => {
          this.submitting.set(false);
          this.errorMsg.set('Profile update failed. Please verify your entries.');
        }
      });
      return;
    }

    this.applicantService.register(payload).subscribe({
      next: app => this.persistApplicant(app),
      error: () => {
        this.submitting.set(false);
        this.errorMsg.set('Registration failed. Please verify your entries.');
      }
    });
  }

  private persistApplicant(applicant: Applicant) {
    const normalized = this.normalizeApplicant(applicant);
    this.currentApplicant.set(normalized);
    if (normalized.id) {
      this.persistApplicantId(normalized.id);
    }
    this.editingProfile.set(false);
    this.submitting.set(false);
    this.formErrors.set({});
    this.errorMsg.set('');
    this.syncProgramDefaultsFromApplicant();
    this.startApplicationsPolling();
    this.refreshApplications();
  }

  private prefillNamesFromAuth() {
    if (this.currentApplicant()) return;

    const firstName = this.authService.userFirstName;
    const lastName = this.authService.userLastName;

    if (!this.regForm.firstName && firstName) {
      this.regForm.firstName = firstName;
    }
    if (!this.regForm.lastName && lastName) {
      this.regForm.lastName = lastName;
    }
  }

  private getIdentityApplicantStorageKey(): string {
    const identity = (this.authService.userIdentity || 'anonymous').trim().toLowerCase();
    return `citizenconnect.applicant.id.${identity}`;
  }

  private persistApplicantId(applicantId: number) {
    localStorage.setItem(this.getIdentityApplicantStorageKey(), String(applicantId));
  }

  private loadSavedApplicant() {
    const key = this.getIdentityApplicantStorageKey();
    const raw = localStorage.getItem(key);
    if (!raw) return;

    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      localStorage.removeItem(key);
      return;
    }

    this.applicantService.getApplicant(parsed).subscribe({
      next: app => {
        const normalized = this.normalizeApplicant(app);
        this.currentApplicant.set(normalized);
        if (normalized.id) {
          this.persistApplicantId(normalized.id);
        }
        this.syncProgramDefaultsFromApplicant();
        this.startApplicationsPolling();
        this.refreshApplications();
      },
      error: () => {
        localStorage.removeItem(key);
      }
    });
  }

  private initializeApplicantContext() {
    this.stopApplicationsPolling();
    this.currentApplicant.set(null);
    this.myApplications.set([]);
    this.regForm = this.buildEmptyForm();
    this.formErrors.set({});
    this.errorMsg.set('');
    this.editingProfile.set(false);
    this.clearLegacyApplicantStorageKeys();
    this.prefillNamesFromAuth();
    this.loadSavedApplicant();
  }

  private clearLegacyApplicantStorageKeys() {
    for (const key of this.legacyApplicantStorageKeys) {
      localStorage.removeItem(key);
    }
  }

  private syncProgramDefaultsFromApplicant() {
    const applicant = this.currentApplicant();
    if (!applicant) return;
    this.foodForm.reportedMonthlyIncome = applicant.monthlyIncome || 0;
  }

  private buildEmptyForm(): Applicant {
    return {
      firstName: this.authService.userFirstName || '',
      lastName: this.authService.userLastName || '',
      ssn: '',
      dob: '',
      address: '',
      state: '',
      zipCode: '',
      country: 'USA',
      monthlyIncome: 0,
      isStudent: false,
      student: false
    };
  }

  private normalizeApplicant(applicant: Applicant): Applicant {
    const studentFlag = applicant.isStudent ?? applicant.student ?? false;
    return {
      ...applicant,
      firstName: (applicant.firstName || '').trim(),
      lastName: (applicant.lastName || '').trim(),
      ssn: (applicant.ssn || '').trim(),
      dob: applicant.dob || '',
      address: (applicant.address || '').trim(),
      state: (applicant.state || '').trim(),
      zipCode: (applicant.zipCode || '').trim(),
      country: (applicant.country || 'USA').trim(),
      monthlyIncome: Number(applicant.monthlyIncome || 0),
      isStudent: studentFlag,
      student: studentFlag
    };
  }

  private validateProfileForm(targetStep?: number): boolean {
    const form = this.normalizeApplicant(this.regForm);
    const errors: Partial<Record<ApplicantField, string>> = { ...this.formErrors() };

    if (!targetStep || targetStep === 1) {
      delete errors.firstName; delete errors.lastName; delete errors.ssn; delete errors.dob;
      if (!form.firstName) errors.firstName = 'First name is required.';
      if (!form.lastName) errors.lastName = 'Last name is required.';
      if (!/^\d{3}-\d{2}-\d{4}$/.test(form.ssn)) errors.ssn = 'Use SSN format 123-45-6789.';

      const dob = form.dob ? new Date(form.dob) : null;
      const today = new Date();
      if (!dob || Number.isNaN(dob.getTime())) {
        errors.dob = 'Date of birth is required.';
      } else {
        const age = today.getFullYear() - dob.getFullYear();
        if (dob > today || age < 0 || age > 120) {
          errors.dob = 'Enter a valid date of birth.';
        }
      }
    }

    if (!targetStep || targetStep === 2) {
      delete errors.address; delete errors.state; delete errors.zipCode; delete errors.country;
      if (!form.address) errors.address = 'Street address is required.';
      if (!form.state) errors.state = 'State is required.';
      if (!/^\d{5}(?:-\d{4})?$/.test(form.zipCode || '')) errors.zipCode = 'Use Zip format 12345 or 12345-6789.';
      if (!form.country) errors.country = 'Country is required.';
    }

    if (!targetStep || targetStep === 3) {
      delete errors.monthlyIncome;
      if (!Number.isFinite(form.monthlyIncome) || form.monthlyIncome < 0) errors.monthlyIncome = 'Enter a valid monthly income.';
    }

    this.formErrors.set(errors);
    this.regForm = form;

    if (targetStep === 1) return !errors.firstName && !errors.lastName && !errors.ssn && !errors.dob;
    if (targetStep === 2) return !errors.address && !errors.state && !errors.zipCode && !errors.country;
    if (targetStep === 3) return !errors.monthlyIncome;

    return Object.keys(errors).length === 0;
  }

  validateAndNextStep(step: number) {
    this.errorMsg.set('');
    if (!this.validateProfileForm(step)) {
      this.errorMsg.set('Please fix the highlighted fields.');
      return;
    }
    this.currentProfileStep.set(step + 1);
  }

  previousStep() {
    this.errorMsg.set('');
    this.currentProfileStep.update(s => Math.max(1, s - 1));
  }

  getFullAddress(applicant?: Applicant | null): string {
    if (!applicant) return '';
    return [applicant.address, applicant.state, applicant.zipCode, applicant.country].filter(Boolean).join(', ');
  }

  maskSsn(ssn?: string): string {
    if (!ssn || ssn.length < 4) return 'Not provided';
    return `***-**-${ssn.slice(-4)}`;
  }

  chatRoomId(): string {
    const accountId = this.chatAccountId();
    return accountId ? `acct-${accountId.toLowerCase()}` : '';
  }

  chatAccountId(): string {
    return (this.currentApplicant()?.accountNumber || '').trim();
  }

  chatDisplayName(): string {
    const applicant = this.currentApplicant();
    if (applicant) {
      const fullName = `${applicant.firstName || ''} ${applicant.lastName || ''}`.trim();
      if (fullName) return fullName;
    }
    return this.authService.userName || 'Applicant';
  }

  openChatNow() {
    window.dispatchEvent(new Event('citizenconnect-open-chat'));
  }

  private isProgramRoute(value: string): value is ProgramRoute {
    return value === 'food' || value === 'health' || value === 'travel' || value === 'license';
  }

  openProgramPage(program: ProgramRoute) {
    this.router.navigate(['/client/dashboard/program', program]);
  }

  backToDashboard() {
    this.router.navigate(['/client/dashboard']);
  }

  programTitle(program: ProgramRoute): string {
    if (program === 'food') return 'Food Assistance';
    if (program === 'health') return 'Health Care';
    if (program === 'travel') return 'Student Travel';
    return "Driver's License";
  }

  private programTypeForRoute(program: ProgramRoute): string {
    return this.programTypeMap[program];
  }

  currentProgramApp(program: ProgramRoute): ProgramApplication | null {
    const type = this.programTypeForRoute(program);
    const app = this.myApplications()
      .filter(a => a.programType === type)
      .sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];
    return app || null;
  }

  isProgramApproved(program: ProgramRoute): boolean {
    return this.currentProgramApp(program)?.status === 'APPROVED';
  }

  private isAwaitingDecisionStatus(status?: string): boolean {
    return status === 'PENDING' || status === 'UNDER_REVIEW';
  }

  isProgramAwaitingDecision(program: ProgramRoute): boolean {
    return this.isAwaitingDecisionStatus(this.currentProgramApp(program)?.status);
  }

  canShowProgramForm(program: ProgramRoute): boolean {
    const app = this.currentProgramApp(program);
    if (!app) return true;
    if (app.status === 'APPROVED') return false;
    return !this.isAwaitingDecisionStatus(app.status);
  }

  primaryActionLabel(program: ProgramRoute): string {
    const app = this.currentProgramApp(program);
    if (!app) return 'Apply Now';
    if (app.status === 'APPROVED') return 'View Details';
    if (this.isAwaitingDecisionStatus(app.status)) return 'Check Status';
    return 'Reapply';
  }

  statusLabel(status?: string): string {
    if (!status) return 'Not Applied';
    if (status === 'APPROVED') return 'Approved';
    if (this.isAwaitingDecisionStatus(status)) return 'Pending Review';
    if (status === 'PENDING_REVIEW') return 'Worker Review';
    if (status === 'UNKNOWN') return 'Under Review';
    return 'Failed - Reapply';
  }

  statusSummary(status?: string): string {
    if (!status) return 'No status yet.';
    if (status === 'APPROVED') return 'Approved and ready.';
    if (this.isAwaitingDecisionStatus(status)) return 'Submitted and under review.';
    if (status === 'PENDING_REVIEW') return 'Flagged for worker review. You can reapply with more details.';
    if (status === 'ADDITIONAL_INFO_REQUIRED') return 'Additional info needed. Update and reapply.';
    if (status === 'REJECTED_UNDERAGE') return 'Failed current criteria. Reapply when eligible.';
    if (status === 'UNKNOWN') return 'Legacy status found. A worker review is recommended.';
    return 'Status updated. Reapply if needed.';
  }

  statusClass(status?: string): string {
    if (status === 'APPROVED') return 'approved';
    if (this.isAwaitingDecisionStatus(status)) return 'pending';
    if (status === 'UNKNOWN') return 'pending';
    return 'failed';
  }

  refreshApplications() {
    if (!this.currentApplicant()?.id) return;
    this.programService.getApplications(this.currentApplicant()!.id!).subscribe({
      next: apps => this.myApplications.set(apps),
      error: () => this.myApplications.set([])
    });
  }

  private afterProgramSubmit() {
    this.refreshApplications();
    this.backToDashboard();
  }

  applyFood() {
    this.foodError.set('');
    if (!this.currentApplicant()) return;

    if (this.foodForm.householdSize < 1) {
      this.foodError.set('Household size must be at least 1.');
      return;
    }
    if (this.foodForm.reportedMonthlyIncome < 0) {
      this.foodError.set('Monthly income cannot be negative.');
      return;
    }

    const app: FoodAssistanceApplication = {
      applicant: { id: this.currentApplicant()!.id } as Applicant,
      householdSize: this.foodForm.householdSize,
      reportedMonthlyIncome: this.foodForm.reportedMonthlyIncome,
      hadPriorBenefitDenial: this.foodForm.hadPriorBenefitDenial,
      receivesOtherAidPrograms: this.foodForm.receivesOtherAidPrograms,
      hasDependentChildren: this.foodForm.hasDependentChildren
    };
    this.programService.applyFood(app).subscribe(() => this.afterProgramSubmit());
  }

  applyHealth() {
    this.healthError.set('');
    if (!this.currentApplicant()) return;

    if (!this.healthForm.gender) {
      this.healthError.set('Please choose gender for eligibility context.');
      return;
    }

    const app: HealthCareApplication = {
      applicant: { id: this.currentApplicant()!.id } as Applicant,
      hasPreExistingConditions: this.healthForm.hasPreExistingConditions,
      employmentStatus: this.healthForm.employmentStatus,
      gender: this.healthForm.gender,
      pregnant: this.healthForm.pregnant,
      minorInHousehold: this.healthForm.minorInHousehold,
      hasDisability: this.healthForm.hasDisability,
      veteran: this.healthForm.veteran
    };
    this.programService.applyHealth(app).subscribe(() => this.afterProgramSubmit());
  }

  applyTravel() {
    this.travelError.set('');
    if (!this.currentApplicant()) return;

    if (!this.travelForm.schoolName.trim() || !this.travelForm.studentId.trim() || !this.travelForm.enrollmentDate) {
      this.travelError.set('School name, student ID, and enrollment date are required.');
      return;
    }

    const app: TravelSupportApplication = {
      applicant: { id: this.currentApplicant()!.id } as Applicant,
      schoolName: this.travelForm.schoolName.trim(),
      studentId: this.travelForm.studentId.trim(),
      major: this.travelForm.major.trim(),
      enrollmentDate: this.travelForm.enrollmentDate,
      fullTimeStudent: this.travelForm.fullTimeStudent
    };
    this.programService.applyTravel(app).subscribe(() => this.afterProgramSubmit());
  }

  applyTech() {
    this.techError.set('');
    if (!this.currentApplicant()) return;

    if (!this.techForm.techOccupation) {
      this.techError.set('Please select a Tech Occupation.');
      return;
    }
    if (!this.techForm.githubUrl.trim()) {
      this.techError.set('GitHub URL is required.');
      return;
    }

    const app: TechSubsidyApplication = {
      applicant: { id: this.currentApplicant()!.id } as Applicant,
      techOccupation: this.techForm.techOccupation,
      githubUrl: this.techForm.githubUrl.trim()
    };
    this.programService.applyTechSubsidy(app).subscribe({
      next: () => this.afterProgramSubmit(),
      error: () => this.techError.set('Submission failed. Check your data.')
    });
  }

  private getQuizScore(): { total: number; score: number; complete: boolean } {
    const complete = !!this.licenseQuiz.q1 && !!this.licenseQuiz.q2 && !!this.licenseQuiz.q3;
    let score = 0;
    if (this.licenseQuiz.q1 === 'first_arrival') score += 1;
    if (this.licenseQuiz.q2 === 'stop') score += 1;
    if (this.licenseQuiz.q3 === 'more_distance') score += 1;
    return { total: 3, score, complete };
  }

  isLicenseRetakeLimitReached(): boolean {
    return this.licenseGameAttempts() >= this.maxLicenseRetakes;
  }

  licenseRetakesRemaining(): number {
    return Math.max(0, this.maxLicenseRetakes - this.licenseGameAttempts());
  }

  licenseGameButtonLabel(): string {
    if (this.licenseGamePassed()) return 'Passed';
    if (this.isLicenseRetakeLimitReached()) return 'No Attempts Left';
    return this.licenseGameCompleted() ? 'Retake' : 'Start Game';
  }

  applyLicense() {
    this.licenseError.set('');
    if (!this.currentApplicant()) return;

    const quiz = this.getQuizScore();
    if (!quiz.complete) {
      this.licenseError.set('Please complete all safety quiz questions.');
      return;
    }
    if (!this.licenseGameCompleted()) {
      this.licenseError.set('Complete the mini driving game first.');
      return;
    }
    if (!this.licenseGamePassed()) {
      if (this.isLicenseRetakeLimitReached()) {
        this.licenseError.set('You used all 3 attempts. Please apply again after 3 months.');
      } else {
        this.licenseError.set('Mini driving game not passed. Retake required.');
      }
      return;
    }

    const dob = new Date(this.currentApplicant()!.dob);
    const age = new Date().getFullYear() - dob.getFullYear();

    const req = {
      ssn: this.currentApplicant()!.ssn,
      applicantName: `${this.currentApplicant()!.firstName} ${this.currentApplicant()!.lastName}`.trim(),
      claimedAge: age,
      quizScore: quiz.score,
      quizTotal: quiz.total,
      gameScore: this.licenseGameScore(),
      gameDurationSeconds: this.gameDurationSeconds,
      gamePassed: this.licenseGamePassed()
    };
    this.programService.applyLicense(req).subscribe(() => {
      this.afterProgramSubmit();
      this.stopLicenseGame();
      this.resetLicenseGame();
    });
  }

  laneToLeftPx(lane: number): number {
    return this.laneLeftPositions[lane] ?? this.laneLeftPositions[1];
  }

  moveCar(direction: DrivingAction) {
    if (!this.licenseGameRunning()) return;
    const currentLane = this.licenseGameLane();
    if (direction === 'LEFT') {
      this.licenseGameLane.set(Math.max(0, currentLane - 1));
    } else {
      this.licenseGameLane.set(Math.min(2, currentLane + 1));
    }
  }

  startLicenseGame() {
    if (this.licenseGamePassed()) return;
    if (this.isLicenseRetakeLimitReached()) {
      this.licenseError.set('You used all 3 attempts. Please apply again after 3 months.');
      return;
    }

    this.licenseGameAttempts.update(v => v + 1);
    this.stopLicenseGame();
    this.resetLicenseGame();
    this.licenseError.set('');
    this.licenseGameRunning.set(true);

    this.gameSpawnTimer = setInterval(() => this.spawnObstacle(), 750);
    this.gameTickTimer = setInterval(() => this.tickGame(), 70);
    this.gameCountdownTimer = setInterval(() => {
      const next = Math.max(0, this.licenseGameTimeLeft() - 1);
      this.licenseGameTimeLeft.set(next);
      if (next <= 0) {
        this.finishLicenseGame();
      }
    }, 1000);
  }

  private spawnObstacle() {
    if (!this.licenseGameRunning()) return;
    const lane = Math.floor(Math.random() * 3);
    const obstacle: Obstacle = {
      id: ++this.obstacleId,
      lane,
      y: -40
    };
    this.licenseGameObstacles.update(prev => [...prev, obstacle]);
  }

  private tickGame() {
    if (!this.licenseGameRunning()) return;

    let collided = false;
    const playerLane = this.licenseGameLane();

    const nextObstacles: Obstacle[] = [];
    for (const obstacle of this.licenseGameObstacles()) {
      const nextY = obstacle.y + 8;

      if (nextY > this.roadHeightPx) {
        this.licenseGameScore.set(this.licenseGameScore() + 1);
        continue;
      }

      const sameLane = obstacle.lane === playerLane;
      const overlap =
        nextY + this.carHeightPx >= this.playerCarTopPx &&
        nextY <= this.playerCarTopPx + this.carHeightPx;
      if (sameLane && overlap) {
        collided = true;
        break;
      }

      nextObstacles.push({ ...obstacle, y: nextY });
    }

    if (collided) {
      this.licenseGameCollision.set(true);
      this.finishLicenseGame();
      return;
    }

    this.licenseGameObstacles.set(nextObstacles);
  }

  private finishLicenseGame() {
    this.stopLicenseGame();
    this.licenseGameCompleted.set(true);
    const passed = !this.licenseGameCollision() && this.licenseGameTimeLeft() === 0;
    this.licenseGamePassed.set(passed);
  }

  private stopLicenseGame() {
    this.licenseGameRunning.set(false);
    if (this.gameCountdownTimer) {
      clearInterval(this.gameCountdownTimer);
      this.gameCountdownTimer = null;
    }
    if (this.gameTickTimer) {
      clearInterval(this.gameTickTimer);
      this.gameTickTimer = null;
    }
    if (this.gameSpawnTimer) {
      clearInterval(this.gameSpawnTimer);
      this.gameSpawnTimer = null;
    }
  }

  private resetLicenseGame() {
    this.licenseGameCompleted.set(false);
    this.licenseGamePassed.set(false);
    this.licenseGameCollision.set(false);
    this.licenseGameTimeLeft.set(this.gameDurationSeconds);
    this.licenseGameScore.set(0);
    this.licenseGameLane.set(1);
    this.licenseGameObstacles.set([]);
    this.obstacleId = 0;
  }

  downloadNoticeByProgram(program: ProgramRoute) {
    const app = this.currentProgramApp(program);
    if (!app?.id) return;
    this.programService.downloadNotice(app.id).subscribe(blob => {
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `notice_${program}_${app.id}.pdf`;
      anchor.click();
      window.URL.revokeObjectURL(url);
    });
  }

  private startApplicationsPolling() {
    this.stopApplicationsPolling();
    if (!this.currentApplicant()?.id) return;

    this.applicationsPollTimer = setInterval(() => {
      this.refreshApplications();
    }, this.applicationsPollIntervalMs);
  }

  private stopApplicationsPolling() {
    if (this.applicationsPollTimer) {
      clearInterval(this.applicationsPollTimer);
      this.applicationsPollTimer = null;
    }
  }
}
