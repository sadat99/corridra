import { CustomerMemberNoticeService } from './member-notice';
import {
  CustomerMemberAccessService,
  memberAccessAvailable,
  type MemberAccessLabels,
} from './member-access';
import {
  CustomerProgrammeProjectionsService,
  customerProgrammeProjectionsEnabled,
} from '@corridra/auth/customer-programme-projections';
import { CustomerDeliveredReportService } from '@corridra/auth/customer-delivered-reports';
import { listDeliveredPublications } from '@corridra/delivery/delivered-publications';
import { InboxService } from '@corridra/communications/inbox';
import { CustomerInboxService } from './customer-inbox';
import { uxSwitchOn } from './ux-switches';
import { realUseEnabled } from '@corridra/auth/customer-production';
import { realReportPublicLinkEnabled } from '@corridra/auth/real-report-access';
import {
  CustomerMissionDraftService,
  customerMissionDraftsEnabled,
} from '@corridra/auth/customer-mission-drafts';
import {
  CustomerProgrammeTemplateService,
  customerProgrammeTemplatesEnabled,
} from '@corridra/auth/customer-programme-templates';
import {
  CustomerProgrammePricingService,
  customerProgrammePricingEnabled,
} from '@corridra/auth/customer-programme-pricing';
import {
  CustomerProgrammeCoordinationService,
  customerProgrammeCoordinationEnabled,
} from '@corridra/auth/customer-programme-coordination';
import {
  CustomerProgrammeEconomicsService,
  customerProgrammeEconomicsEnabled,
} from '@corridra/auth/customer-programme-economics';
import {
  CustomerOrganisationProfileService,
  customerOrganisationProfilesEnabled,
} from '@corridra/auth/customer-organisation-profiles';
import { CustomerPersonalProfileService } from '@corridra/auth/customer-personal-profiles';
import {
  CustomerProfilePictureErasure,
  CustomerProfilePictureService,
} from '@corridra/auth/customer-profile-pictures';
import { createAvatarStorage } from '@corridra/evidence/avatar-storage';
import { createMessageStorage } from '@corridra/evidence/message-storage';
import {
  CustomerProgrammeTermsService,
  customerProgrammeTermsEnabled,
} from '@corridra/auth/customer-programme-terms';
import {
  CustomerServiceRequestService,
  customerServiceRequestsEnabled,
} from '@corridra/auth/customer-service-requests';
import {
  CustomerBillingService,
  customerBillingEnabled,
  customerRealBillingEnabled,
} from '@corridra/auth/customer-billing';
import {
  CustomerInvoicingService,
  customerInvoicingEnabled,
} from '@corridra/auth/customer-invoicing';
import { CustomerRealInvoicingService } from '@corridra/auth/customer-invoicing-real';
import { CustomerSimulatedPaymentsService } from '@corridra/auth/customer-payments-simulated';
import { CustomerSimulatedPaymentsStaffService } from '@corridra/delivery/customer-payments-simulated-staff';
import { CustomerRealInvoicingStaffService } from '@corridra/delivery/customer-invoicing-real-staff';
import { InvoiceIssuerService } from '@corridra/auth/customer-invoicing-real-issuer';
import { CustomerServiceStaffService } from '@corridra/delivery/customer-service-staff';
import { CustomerBillingStaffService } from '@corridra/delivery/customer-billing-staff';
import { CustomerInvoicingStaffService } from '@corridra/delivery/customer-invoicing-staff';
import {
  CustomerMemberRoleService,
  customerMemberRolesEnabled,
} from '@corridra/auth/customer-member-roles';
import {
  CustomerWorkspaceLifecycleService,
  customerWorkspaceLifecycleEnabled,
} from '@corridra/auth/customer-workspace-lifecycle';
import { CustomerErasureQueue } from '@corridra/auth/customer-erasure-queue';
import {
  CustomerProblemReports,
  problemReportsOffered,
  StaffProblemReports,
  TeamProblemReports,
} from '@corridra/auth/problem-reports';
import {
  CustomerAccountLifecycleService,
  customerAccountLifecycleEnabled,
} from '@corridra/auth/customer-account-lifecycle';
import {
  CustomerOrganisationLinkService,
  StaffOrganisationLinkService,
  customerOrganisationLinksEnabled,
} from '@corridra/auth/customer-organisation-links';
import { StaffOrganisationCatalogueService } from '@corridra/auth/organisation-source-rights';
import {
  CustomerProgrammeContextService,
  customerProgrammeContextEnabled,
} from '@corridra/auth/customer-programme-context';
import {
  CustomerMissionShareService,
  customerMissionSharesEnabled,
} from '@corridra/auth/customer-mission-shares';
import {
  customerIssuerFromEnv,
  customerOpenAdmission,
  customerProductionLocked,
} from '@corridra/auth/customer-production';
import 'server-only';
import { recoverableResource } from './recoverable-resource';
import { localFixtureAdapter } from '@corridra/intelligence/local-fixture';
import { IntelligenceService } from '@corridra/intelligence/service';
import { NetworkService } from '@corridra/network';
import { NetworkInvitations } from '@corridra/auth/network-invitations';
import { Pool, assertRestrictedPool } from '@corridra/db';
import { createIdentity } from '@corridra/auth';
import { operatorRecoveryMailer } from '@corridra/auth/recovery-mail';
import { OperatorSetup } from '@corridra/auth/operator-setup';
import { AccessService } from '@corridra/auth/access';
import {
  CustomerWorkspaceService,
  customerWorkspacesEnabled,
} from '@corridra/auth/customer-workspaces';
import { CustomerRequestService, customerRequestsEnabled } from '@corridra/auth/customer-requests';
import { CustomerRequestMessageService } from '@corridra/auth/customer-request-messages';
import { CustomerMoveService, customerMovesEnabled } from '@corridra/auth/customer-moves';
import { MissionMoveService } from '@corridra/missions/moves';
import { RequestWithdrawalSignalService } from '@corridra/missions/request-withdrawal-signal';
import { RequestMessageStaffService } from '@corridra/missions/request-message-staff';
import { OperatorAssignmentService } from '@corridra/auth/operator-assignment';
import {
  CustomerNotificationService,
  PulseService,
  databaseRecipientSource,
  customerNotificationWithdrawalEnabled,
} from '@corridra/auth/customer-notifications';
import { MissionMailService, missionMailApplicationEnabled } from '@corridra/auth/mission-mail';
import { ViewAsService } from '@corridra/auth/view-as';
import {
  CustomerProgrammeService,
  customerProgrammesEnabled,
} from '@corridra/auth/customer-programmes';
import {
  CustomerParticipantService,
  customerParticipantsEnabled,
} from '@corridra/auth/customer-participants';
import {
  CustomerCompanyService,
  customerCompaniesEnabled,
} from '@corridra/auth/customer-companies';
import {
  CustomerSavedMissionService,
  customerSavedMissionsEnabled,
} from '@corridra/auth/customer-saved-missions';
import {
  CustomerRequestDetailService,
  customerRequestDetailsEnabled,
} from '@corridra/auth/customer-request-details';
import {
  CustomerDecisionService,
  customerDecisionsEnabled,
} from '@corridra/auth/customer-decisions';
import { DecisionDisclosureService } from '@corridra/delivery/decision-disclosures';
import { SpecificationConfirmationService } from '@corridra/delivery/specification-confirmation';
import {
  CustomerSpecificationConfirmationService,
  customerSpecificationConfirmationEnabled,
} from '@corridra/auth/customer-specification-confirmation';
import { CustomerBookService, customerBooksEnabled } from '@corridra/auth/customer-books';
import { HelperInterestService } from '@corridra/auth/helper-interest';
import { StaffProgrammeDesk } from '@corridra/auth/staff-programme-desk';
import {
  CustomerProgrammePublicationService,
  ProgrammePageReader,
  StaffProgrammeApplications,
  customerProgrammePagesEnabled,
} from '@corridra/auth/customer-programme-publication';
import {
  CustomerDecisionCardService,
  DecisionCardReader,
  customerDecisionCardsEnabled,
} from '@corridra/auth/customer-decision-cards';
import {
  CustomerAssignedMissionService,
  customerDeliveryEnabled,
} from '@corridra/auth/customer-assigned-missions';
import { CustomerDeliveryService } from '@corridra/delivery/customer-delivery';
import { neonAuth } from './neon-auth';
import { EvidenceService, type MalwareScanner } from '@corridra/evidence';
import { ClamAvScanner } from '@corridra/evidence/adapters';
import { createEvidenceStorage } from '@corridra/evidence/storage';
import { readFoundationConfig } from '@corridra/config';
import { CounterpartyService } from '@corridra/counterparties';
import { SupplyCandidateService } from '@corridra/counterparties/supply-candidates';
import { MissionService } from '@corridra/missions';
import { DeliveryService } from '@corridra/delivery';
import { DeliveryExperienceService } from '@corridra/delivery/experience';
import { ReplyReviewService } from '@corridra/delivery/reply-review';
import { OpportunityService } from '@corridra/opportunities';
import { MeetingService } from '@corridra/missions/meetings';
import { CommercialMissionService } from '@corridra/missions/commercial';
import { CorridorService } from '@corridra/missions/corridors';
import { OperationsService } from '@corridra/missions/operations';
import { RoutePackContentService } from '@corridra/missions/route-pack-content';
import { RoutePackSheetService } from '@corridra/missions/route-pack-sheet';
import { CommunicationService } from '@corridra/communications';
import { OutreachChannel } from '@corridra/communications/adapters';
import { OutboxDispatcher } from '@corridra/workflows';
function createServices() {
  const config = readFoundationConfig();
  if (!config) return null;
  const runtimePool = new Pool({
    connectionString: config.RUNTIME_DATABASE_URL,
    max: 5,
    connectionTimeoutMillis: 15000,
  });
  const authPool = new Pool({
    connectionString: config.AUTH_DATABASE_URL,
    max: 3,
    connectionTimeoutMillis: 15000,
  });
  const identity = createIdentity({
    pool: authPool,
    secret: config.AUTH_SECRET,
    baseURL: config.APP_ORIGIN,
    basePath: '/api/operator-auth',
    sendPasswordRecovery: operatorRecoveryMailer(),
  });
  const configuredStorage = createEvidenceStorage();
  // A broken picture store configuration must not take down every other service: pictures are then unavailable (503).
  let avatarStorage: ReturnType<typeof createAvatarStorage> = null;
  try {
    avatarStorage = createAvatarStorage();
  } catch {
    console.warn(JSON.stringify({ code: 'profile_picture_storage_unconfigured', status: 503 }));
  }
  // The same for message files (ADR-098): a broken store configuration leaves messages without files, never the app down.
  let messageStorage: ReturnType<typeof createMessageStorage> = null;
  try {
    messageStorage = createMessageStorage();
  } catch {
    console.warn(JSON.stringify({ code: 'message_file_storage_unconfigured', status: 503 }));
  }
  const storage = configuredStorage ?? {
    async put() {
      throw new Error('Evidence storage is not configured');
    },
    async get() {
      throw new Error('Evidence storage is not configured');
    },
  };
  let scanner: MalwareScanner = {
    async scan() {
      return { verdict: 'ERROR', engine: 'unconfigured' };
    },
  };
  if (process.env.CLAMAV_HOST)
    scanner = new ClamAvScanner(process.env.CLAMAV_HOST, Number(process.env.CLAMAV_PORT ?? 3310));
  let inferenceAdapter;
  let aiEnabled = process.env.CORRIDRA_AI_ENABLED === 'true';
  try {
    inferenceAdapter = localFixtureAdapter(
      config.DATABASE_REGION,
      process.env.VERCEL_ENV,
      process.env.CORRIDRA_AI_FIXTURE_URL,
    );
  } catch {
    aiEnabled = false;
  }
  const ready = Promise.all([
    assertRestrictedPool(runtimePool),
    assertRestrictedPool(authPool, 'corridra_auth'),
  ]);
  void ready.catch(() => {
    void Promise.allSettled([runtimePool.end(), authPool.end()]);
  });
  const readCustomerSession = async () => {
    const auth = neonAuth();
    if (!auth) throw new Error('Customer identity is unavailable');
    const { data, error } = await auth.getSession({ query: { disableCookieCache: true } });
    if (error) throw new Error('Customer identity is unavailable');
    if (!data?.user || !data.session) return null;
    return {
      subject: data.user.id,
      emailVerified: data.user.emailVerified,
      email: data.user.email,
      expiresAt: new Date(data.session.expiresAt),
      signedInAt: new Date(data.session.createdAt),
    };
  };
  // Mission mail. The service is cheap and always built (mute links must keep working if the switch is
  // turned off later). The port that queues mail exists only while the switch is on, so with it off a
  // request is stored exactly as before. Delivery starts only after the request commits, and the
  // workflow is imported lazily to keep the workflow and this module from importing each other.
  const missionMail = new MissionMailService(runtimePool, config.AUTH_SECRET);
  const missionMailPort = missionMailApplicationEnabled()
    ? {
        enqueue: (
          db: Parameters<MissionMailService['enqueue']>[0],
          input: Parameters<MissionMailService['enqueue']>[1],
        ) => missionMail.enqueue(db, input),
        dispatch: async (job: Parameters<MissionMailService['send']>[0]) => {
          const { missionMailOrchestrator } = await import('./mission-mail-orchestrator');
          await missionMailOrchestrator.start(job);
        },
      }
    : undefined;
  const inbox = new InboxService(runtimePool);
  return {
    config,
    ...identity,
    missionMail,
    viewAs: new ViewAsService(runtimePool),
    inbox,
    customerInbox: new CustomerInboxService(
      runtimePool,
      authPool,
      {
        enabled: customerRequestsEnabled() && uxSwitchOn('CORRIDRA_NOTIFICATIONS_V2'),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
      inbox,
    ),
    operatorSetup: new OperatorSetup(authPool),
    networkInvitations: new NetworkInvitations(
      authPool,
      process.env.CORRIDRA_NETWORK_ENABLED === 'true',
    ),
    access: new AccessService(runtimePool, authPool),
    customerWorkspaces: new CustomerWorkspaceService(
      runtimePool,
      authPool,
      {
        enabled: customerWorkspacesEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    decisionDisclosures: new DecisionDisclosureService(runtimePool),
    specificationConfirmations: new SpecificationConfirmationService(runtimePool),
    customerSpecificationConfirmations: new CustomerSpecificationConfirmationService(
      runtimePool,
      authPool,
      {
        enabled: customerSpecificationConfirmationEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerBooks: new CustomerBookService(
      runtimePool,
      authPool,
      {
        enabled: customerBooksEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerDecisionCards: new CustomerDecisionCardService(
      runtimePool,
      authPool,
      {
        enabled: customerDecisionCardsEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
      config.AUTH_SECRET,
    ),
    decisionCardReader: new DecisionCardReader(runtimePool),
    customerProgrammePages: new CustomerProgrammePublicationService(
      runtimePool,
      authPool,
      {
        enabled: customerProgrammePagesEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    programmePageReader: new ProgrammePageReader(runtimePool),
    customerDecisions: new CustomerDecisionService(
      runtimePool,
      authPool,
      {
        enabled: customerDecisionsEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerDelivery: new CustomerDeliveryService(
      runtimePool,
      uxSwitchOn('CORRIDRA_NOTIFICATIONS_V2')
        ? async (db, commandId) => {
            const receipt = await inbox.recordReportPublished(db, commandId);
            return async () => {
              const { notifyRecorded } = await import('./notify');
              return notifyRecorded(
                { ...receipt, recipientKind: 'customer', type: 'REPORT_PUBLISHED', locale: 'en' },
                receipt.id,
              );
            };
          }
        : undefined,
    ),
    // CQ-77: reports published for the customer's own requests (WS-B service, WS-C lister).
    customerDeliveredReports: new CustomerDeliveredReportService(
      runtimePool,
      authPool,
      {
        enabled: customerDeliveryEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
      listDeliveredPublications,
    ),
    customerAssignedMissions: new CustomerAssignedMissionService(
      runtimePool,
      authPool,
      {
        enabled: customerDeliveryEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerCompanies: new CustomerCompanyService(
      runtimePool,
      authPool,
      {
        enabled: customerCompaniesEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerMissionShares: new CustomerMissionShareService(
      runtimePool,
      authPool,
      {
        enabled: customerMissionSharesEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerParticipants: new CustomerParticipantService(
      runtimePool,
      authPool,
      {
        enabled: customerParticipantsEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
      async (invitation) => (await import('./notify')).notifyParticipantInvitation(invitation),
    ),
    customerProgrammeTemplates: new CustomerProgrammeTemplateService(
      runtimePool,
      authPool,
      {
        enabled: customerProgrammeTemplatesEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerProgrammeTerms: new CustomerProgrammeTermsService(
      runtimePool,
      authPool,
      {
        enabled: customerProgrammeTermsEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerProgrammeProjections: new CustomerProgrammeProjectionsService(
      runtimePool,
      authPool,
      {
        enabled: customerProgrammeProjectionsEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerProgrammePricing: new CustomerProgrammePricingService(
      runtimePool,
      authPool,
      {
        enabled: customerProgrammePricingEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerProgrammeCoordination: new CustomerProgrammeCoordinationService(
      runtimePool,
      authPool,
      {
        enabled: customerProgrammeCoordinationEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerProgrammeEconomics: new CustomerProgrammeEconomicsService(
      runtimePool,
      authPool,
      {
        enabled: customerProgrammeEconomicsEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerMissionDrafts: new CustomerMissionDraftService(
      runtimePool,
      authPool,
      {
        enabled: customerMissionDraftsEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerMoves: new CustomerMoveService(
      runtimePool,
      authPool,
      {
        enabled: customerMovesEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    moves: new MissionMoveService(runtimePool),
    withdrawalSignal: new RequestWithdrawalSignalService(runtimePool),
    requestMessageStaff: new RequestMessageStaffService(runtimePool),
    messageStorage,
    // ADR-094: bulk assignment, service targets, next-action versions and count-only Today reads.
    assignment: new OperatorAssignmentService(runtimePool),
    customerNotifications: new CustomerNotificationService(
      runtimePool,
      authPool,
      {
        // The page and the route decide what the Pulse switch allows (only switching off when it is off).
        enabled: customerNotificationWithdrawalEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    // Pulse reads the verified address of the account that owns the request inside the database, at send
    // time, and only for a person who switched email on (ADR-067). It sends nothing unless the switch, real
    // use and the database control are all on. The service is always built: mute links must keep working
    // if the switch is turned off later.
    pulse: new PulseService(runtimePool, config.AUTH_SECRET, databaseRecipientSource(runtimePool)),
    customerMemberRoles: new CustomerMemberRoleService(
      runtimePool,
      authPool,
      {
        enabled: customerMemberRolesEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerWorkspaceLifecycle: new CustomerWorkspaceLifecycleService(
      runtimePool,
      authPool,
      {
        enabled: customerWorkspaceLifecycleEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerErasureQueue: new CustomerErasureQueue(runtimePool),
    customerProblemReports: new CustomerProblemReports(
      runtimePool,
      authPool,
      {
        enabled: customerWorkspacesEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    teamProblemReports: new TeamProblemReports(runtimePool),
    problemReportsOffered: () => problemReportsOffered(runtimePool),
    staffProblemReports: new StaffProblemReports(runtimePool),
    staffProgrammeApplications: new StaffProgrammeApplications(runtimePool),
    staffProgrammeDesk: new StaffProgrammeDesk(runtimePool),
    helperInterest: new HelperInterestService(runtimePool, config.AUTH_SECRET),
    customerAccountLifecycle: new CustomerAccountLifecycleService(
      runtimePool,
      authPool,
      {
        enabled: customerAccountLifecycleEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerOrganisationLinks: new CustomerOrganisationLinkService(
      runtimePool,
      authPool,
      {
        enabled: customerOrganisationLinksEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    staffOrganisationLinks: new StaffOrganisationLinkService(runtimePool),
    staffOrganisationCatalogue: new StaffOrganisationCatalogueService(runtimePool),
    customerServiceStaff: new CustomerServiceStaffService(
      runtimePool,
      uxSwitchOn('CORRIDRA_NOTIFICATIONS_V2')
        ? async (db, commandId) => {
            const receipt = await inbox.recordQuoteSent(db, commandId);
            return async () => {
              const { notifyRecorded } = await import('./notify');
              return notifyRecorded(
                { ...receipt, recipientKind: 'customer', type: 'QUOTE_SENT', locale: 'en' },
                receipt.id,
              );
            };
          }
        : undefined,
    ),
    customerBillingStaff: new CustomerBillingStaffService(runtimePool, () =>
      customerRealBillingEnabled(),
    ),
    customerInvoicingStaff: new CustomerInvoicingStaffService(runtimePool),
    customerRealInvoicingStaff: new CustomerRealInvoicingStaffService(runtimePool),
    invoiceIssuer: new InvoiceIssuerService(runtimePool),
    customerSimulatedPaymentsStaff: new CustomerSimulatedPaymentsStaffService(runtimePool),
    customerSimulatedPayments: new CustomerSimulatedPaymentsService(
      runtimePool,
      authPool,
      {
        enabled: customerRealBillingEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerRealInvoicing: new CustomerRealInvoicingService(
      runtimePool,
      authPool,
      {
        enabled: customerRealBillingEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerInvoicing: new CustomerInvoicingService(
      runtimePool,
      authPool,
      {
        enabled: customerInvoicingEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerBilling: new CustomerBillingService(
      runtimePool,
      authPool,
      {
        enabled: customerBillingEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerServiceRequests: new CustomerServiceRequestService(
      runtimePool,
      authPool,
      {
        enabled: customerServiceRequestsEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
      uxSwitchOn('CORRIDRA_NOTIFICATIONS_V2')
        ? async (db, commandId) => {
            const receipt = await inbox.recordQuoteAccepted(db, commandId);
            return async () => {
              const { notifyRecorded } = await import('./notify');
              return notifyRecorded(
                {
                  ...receipt,
                  recipientEmail: await inbox.staffEmail(authPool, receipt),
                  recipientKind: 'staff',
                  type: 'QUOTE_ACCEPTED',
                  locale: 'en',
                },
                receipt.id,
              );
            };
          }
        : undefined,
    ),
    customerOrganisationProfiles: new CustomerOrganisationProfileService(
      runtimePool,
      authPool,
      {
        enabled: customerOrganisationProfilesEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    // ADR-086: the signed-in person's own optional details and account security record. On with customer workspaces;
    // the routes answer 503 module_unavailable until the optional database module is installed.
    customerPersonalProfiles: new CustomerPersonalProfileService(
      runtimePool,
      authPool,
      {
        enabled: customerWorkspacesEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
      config.AUTH_SECRET,
    ),
    // ADR-088: the person's own profile picture, on the private store evidence uses (same settings, own path). The routes
    // answer 404 until the reviewed profilePicture capability is on, and 503 until the database module is installed.
    customerProfilePictures: new CustomerProfilePictureService(
      runtimePool,
      authPool,
      {
        enabled: customerWorkspacesEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
      config.AUTH_SECRET,
    ),
    customerProfilePictureErasure: new CustomerProfilePictureErasure(runtimePool),
    avatarStorage,
    customerProgrammeContext: new CustomerProgrammeContextService(
      runtimePool,
      authPool,
      {
        enabled: customerProgrammeContextEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerProgrammes: new CustomerProgrammeService(
      runtimePool,
      authPool,
      {
        enabled: customerProgrammesEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerRequests: new CustomerRequestService(
      runtimePool,
      authPool,
      {
        enabled: customerRequestsEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
      missionMailPort,
      uxSwitchOn('CORRIDRA_NOTIFICATIONS_V2')
        ? (db, requestId) => inbox.recordRequestReceived(db, requestId)
        : undefined,
    ),
    customerRequestMessages: new CustomerRequestMessageService(
      runtimePool,
      authPool,
      {
        enabled: customerRequestsEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerSavedMissions: new CustomerSavedMissionService(
      runtimePool,
      authPool,
      {
        enabled: customerSavedMissionsEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    // ADR-087 U4: the member notice state and dismissal. Same options as saved reports; CORRIDRA_MEMBER_NOTICE is read inside.
    customerMemberNotice: new CustomerMemberNoticeService(
      runtimePool,
      authPool,
      {
        enabled: customerSavedMissionsEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    // ADR-087 U5: owners and admins read members' saved reports and decision cards. Same options as saved reports;
    // CORRIDRA_MEMBER_ACCESS is read inside, and the database decides every read.
    customerMemberAccess: new CustomerMemberAccessService(
      runtimePool,
      authPool,
      {
        enabled: customerSavedMissionsEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    customerRequestDetails: new CustomerRequestDetailService(
      runtimePool,
      authPool,
      {
        enabled: customerRequestDetailsEnabled(),
        synthetic: config.DATA_ENVIRONMENT === 'synthetic',
        dataMode: realUseEnabled() ? 'real' : 'synthetic',
        production: customerProductionLocked(),
        openAdmission: customerOpenAdmission(),
        issuer: customerIssuerFromEnv(),
      },
      readCustomerSession,
    ),
    intelligence: new IntelligenceService(runtimePool, aiEnabled, inferenceAdapter),
    network: new NetworkService(
      runtimePool,
      process.env.CORRIDRA_NETWORK_ENABLED === 'true',
      uxSwitchOn('CORRIDRA_NOTIFICATIONS_V2')
        ? async (db, commandId) => {
            const receipt = await inbox.recordTaskAssigned(db, commandId);
            return async () => {
              const { notifyRecorded } = await import('./notify');
              return notifyRecorded(
                {
                  ...receipt,
                  recipientEmail: await inbox.staffEmail(authPool, receipt),
                  recipientKind: 'staff',
                  type: 'TASK_ASSIGNED',
                  locale: 'en',
                },
                receipt.id,
              );
            };
          }
        : undefined,
    ),
    counterparties: new CounterpartyService(runtimePool),
    supplyCandidates: new SupplyCandidateService(runtimePool),
    missions: new MissionService(
      runtimePool,
      config.AUTH_SECRET,
      realUseEnabled() ? 'real' : 'synthetic',
      uxSwitchOn('CORRIDRA_NOTIFICATIONS_V2')
        ? async (db, replyId) => {
            const receipt = await inbox.recordReplyPosted(db, replyId);
            if (!receipt) return undefined;
            return async () => {
              const { notifyRecorded } = await import('./notify');
              return notifyRecorded(
                { ...receipt, recipientKind: 'customer', type: 'REPLY_POSTED', locale: 'en' },
                receipt.id,
              );
            };
          }
        : undefined,
    ),
    delivery: new DeliveryService(
      runtimePool,
      new MissionService(runtimePool, config.AUTH_SECRET, realUseEnabled() ? 'real' : 'synthetic'),
      config.AUTH_SECRET,
      () => realReportPublicLinkEnabled(),
    ),
    deliveryExperience: new DeliveryExperienceService(runtimePool),
    replyReview: new ReplyReviewService(runtimePool),
    meetings: new MeetingService(runtimePool),
    commercialMissions: new CommercialMissionService(runtimePool),
    corridors: new CorridorService(runtimePool),
    operations: new OperationsService(runtimePool),
    routePackContent: new RoutePackContentService(runtimePool),
    // ADR-093 G: the route pack sheet writes through the same corridor, operations and content services.
    routePackSheet: new RoutePackSheetService(
      runtimePool,
      new CorridorService(runtimePool),
      new OperationsService(runtimePool),
      new RoutePackContentService(runtimePool),
    ),
    opportunities: new OpportunityService(runtimePool),
    communications: new CommunicationService(runtimePool, config.AUTH_SECRET),
    // ADR-090: sample channels go down the sample lane; EMAIL goes down the real lane, which is off unless its
    // switch is on.
    dispatcher: new OutboxDispatcher(
      runtimePool,
      new OutreachChannel(runtimePool, config.AUTH_SECRET),
    ),
    evidence: new EvidenceService(
      runtimePool,
      storage,
      scanner,
      config.EVIDENCE_SCAN_MODE === 'bypass',
    ),
    ready,
    scanMode: config.EVIDENCE_SCAN_MODE,
    uploadsConfigured:
      !!configuredStorage && (config.EVIDENCE_SCAN_MODE === 'bypass' || !!process.env.CLAMAV_HOST),
  };
}
export const foundations = recoverableResource(createServices);

// ADR-087 U5, for server pages: the S3 label names workspace owners and admins only when CORRIDRA_MEMBER_ACCESS is on and part 1
// of the member access module is installed; the S4 label also needs part 2 (decision cards). Fails closed to today's labels.
export function memberAccessForPage(): Promise<MemberAccessLabels> {
  return memberAccessAvailable(async () => {
    const services = foundations();
    if (!services) return { reports: false, cards: false };
    await services.ready;
    return services.customerMemberAccess.installedForLabels();
  });
}
