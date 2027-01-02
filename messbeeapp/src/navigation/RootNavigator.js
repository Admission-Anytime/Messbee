import React, { useState, useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';

import SplashScreen from '../screens/onboarding/SplashScreen';
import OnboardingScreen from '../screens/onboarding/OnboardingScreen';
import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';
import OtpVerificationScreen from '../screens/auth/OtpVerificationScreen';
import PhoneVerifiedSuccessScreen from '../screens/auth/PhoneVerifiedSuccessScreen';
import BottomTabNavigator from './BottomTabNavigator';
import ChatDetailScreen from '../screens/main/ChatDetailScreen';
import ContactCrmScreen from '../screens/main/ContactCrmScreen';
import TemplateSelectionScreen from '../screens/main/TemplateSelectionScreen';
import BotMenuScreen from '../screens/main/BotMenuScreen';
import CrmPipelineScreen from '../screens/main/CrmPipelineScreen';
import LabelsScreen from '../screens/main/LabelsScreen';
import LabelDetailsScreen from '../screens/main/LabelDetailsScreen';
import EditLabelScreen from '../screens/main/EditLabelScreen';
import AddLabelScreen from '../screens/main/AddLabelScreen';
import AddContactScreen from '../screens/main/AddContactScreen';
import TemplatesScreen from '../screens/main/TemplatesScreen';
import BroadcastCampaignsScreen from '../screens/main/BroadcastCampaignsScreen';
import CampaignDetailScreen from '../screens/main/CampaignDetailScreen';
import SettingsScreen from '../screens/main/SettingsScreen';
import ProfileScreen from '../screens/main/ProfileScreen';
import BusinessProfileScreen from '../screens/main/BusinessProfileScreen';
import PersonalInfoScreen from '../screens/main/PersonalInfoScreen';
import ApiManagementScreen from '../screens/main/ApiManagementScreen';
import ApiStatusScreen from '../screens/main/ApiStatusScreen';
import SecuritySettingsScreen from '../screens/main/SecuritySettingsScreen';
import NotificationsSettingsScreen from '../screens/main/NotificationsSettingsScreen';
import CustomFieldsScreen from '../screens/main/CustomFieldsScreen';
import CreateCustomFieldScreen from '../screens/main/CreateCustomFieldScreen';
import EditCustomFieldScreen from '../screens/main/EditCustomFieldScreen';
import QuickRepliesScreen from '../screens/main/QuickRepliesScreen';
import AddQuickReplyScreen from '../screens/main/AddQuickReplyScreen';
import EditQuickReplyScreen from '../screens/main/EditQuickReplyScreen';
import StatusScreen from '../screens/main/StatusScreen';
import AnalyticsOverviewScreen from '../screens/analytics/AnalyticsOverviewScreen';
import ConversationalAnalyticsScreen from '../screens/analytics/ConversationalAnalyticsScreen';
import MessageAnalyticsScreen from '../screens/analytics/MessageAnalyticsScreen';
import TemplateAnalyticsScreen from '../screens/analytics/TemplateAnalyticsScreen';
import CampaignAnalyticsScreen from '../screens/analytics/CampaignAnalyticsScreen';
import GrowthOpportunityScreen from '../screens/analytics/GrowthOpportunityScreen';
import WhatsAppPricingScreen from '../screens/analytics/WhatsAppPricingScreen';
import TemplateVariablesScreen from '../screens/main/TemplateVariablesScreen';
import ConfirmSendTemplateScreen from '../screens/main/ConfirmSendTemplateScreen';
import TemplateSuccessScreen from '../screens/main/TemplateSuccessScreen';
import ContactProfileScreen from '../screens/main/ContactProfileScreen';
import EditContactProfileScreen from '../screens/main/EditContactProfileScreen';
import ContactFullHistoryScreen from '../screens/main/ContactFullHistoryScreen';
import ManageLabelsModal from '../screens/main/ManageLabelsModal';
import UpdateLeadStatusModal from '../screens/main/UpdateLeadStatusModal';
import ArchivedChatsScreen from '../screens/main/ArchivedChatsScreen';
import WhatsAppConfigScreen from '../screens/whatsappConfig/WhatsAppConfigScreen';
import ConnectionHealthScreen from '../screens/whatsappConfig/ConnectionHealthScreen';
import ApiCredentialsScreen from '../screens/whatsappConfig/ApiCredentialsScreen';
import WebhookSettingsScreen from '../screens/whatsappConfig/WebhookSettingsScreen';
import SubscribedEventsScreen from '../screens/whatsappConfig/SubscribedEventsScreen';
import PhoneNumberStatusScreen from '../screens/whatsappConfig/PhoneNumberStatusScreen';
import WhatsAppTwoStepScreen from '../screens/whatsappConfig/WhatsAppTwoStepScreen';
import WhatsAppDisconnectedScreen from '../screens/whatsappConfig/WhatsAppDisconnectedScreen';
import ReconnectWhatsAppScreen from '../screens/whatsappConfig/ReconnectWhatsAppScreen';
import NotificationsScreen from '../screens/main/NotificationsScreen';
import CommerceCatalogScreen from '../screens/main/CommerceCatalogScreen';
import CommerceHubScreen from '../screens/main/CommerceHubScreen';
import PaymentListScreen from '../screens/main/PaymentListScreen';
import PaymentDetailsScreen from '../screens/main/PaymentDetailsScreen';
import AutomationDashboardScreen from '../screens/main/AutomationDashboardScreen';
import CreateAutomationScreen from '../screens/automation/CreateAutomationScreen';
import AutomationFlowBuilderScreen from '../screens/automation/AutomationFlowBuilderScreen';
import AutomationNodeConfigScreen from '../screens/automation/AutomationNodeConfigScreen';
import PublishAutomationScreen from '../screens/automation/PublishAutomationScreen';
import AutomationSimulatorScreen from '../screens/automation/AutomationSimulatorScreen';
import WelcomeNewUsersScreen from '../screens/automation/WelcomeNewUsersScreen';
import WelcomeMessageSettingsScreen from '../screens/automation/WelcomeMessageSettingsScreen';
import SelectChatbotFlowScreen from '../screens/automation/SelectChatbotFlowScreen';
import WelcomeFlowPreviewScreen from '../screens/automation/WelcomeFlowPreviewScreen';
import AwayMessageSettingsScreen from '../screens/automation/AwayMessageSettingsScreen';
import FallbackMessageSettingsScreen from '../screens/automation/FallbackMessageSettingsScreen';
import AutomationGlobalSettingsScreen from '../screens/automation/AutomationGlobalSettingsScreen';
import InventoryScreen from '../screens/main/InventoryScreen';
import BusinessOsHubScreen from '../screens/businessos/BusinessOsHubScreen';
import BusinessBillDetailScreen from '../screens/businessos/BusinessBillDetailScreen';
import BusinessBranchDetailScreen from '../screens/businessos/BusinessBranchDetailScreen';
import BusinessPartyDetailScreen from '../screens/businessos/BusinessPartyDetailScreen';
import BusinessCatalogShareScreen from '../screens/businessos/BusinessCatalogShareScreen';
import BusinessPulseAnalyticsScreen from '../screens/businessos/BusinessPulseAnalyticsScreen';
import BusinessStockAuditScreen from '../screens/businessos/BusinessStockAuditScreen';
import BusinessNetworkDirectoryScreen from '../screens/businessos/BusinessNetworkDirectoryScreen';
import BillingInvoicesScreen from '../screens/main/BillingInvoicesScreen';
import ContactGroupsScreen from '../screens/main/ContactGroupsScreen';
import MediaLibraryScreen from '../screens/main/MediaLibraryScreen';
import WhatsAppQrScreen from '../screens/main/WhatsAppQrScreen';
import TeamPerformanceScreen from '../screens/main/TeamPerformanceScreen';
import SuppliersPurchasesScreen from '../screens/main/SuppliersPurchasesScreen';
import CategoriesCustomersScreen from '../screens/main/CategoriesCustomersScreen';
import TeamManagementScreen from '../screens/main/TeamManagementScreen';
import EntitiesBookingsScreen from '../screens/main/EntitiesBookingsScreen';
import WorkspaceSettingsScreen from '../screens/main/WorkspaceSettingsScreen';
import SubscriptionPlansScreen from '../screens/main/SubscriptionPlansScreen';
import PlanBillingCenterScreen from '../screens/main/PlanBillingCenterScreen';
import HelpSupportScreen from '../screens/main/HelpSupportScreen';
import PrivacyPolicyScreen from '../screens/main/PrivacyPolicyScreen';
import TermsConditionsScreen from '../screens/main/TermsConditionsScreen';
import ProductDetailsScreen from '../screens/main/ProductDetailsScreen';
import AddProductScreen from '../screens/main/AddProductScreen';
import InventoryDetailsScreen from '../screens/main/InventoryDetailsScreen';
import StockAdjustmentScreen from '../screens/main/StockAdjustmentScreen';
import CreatePurchaseBillScreen from '../screens/inventory/CreatePurchaseBillScreen';
import CreateSalesInvoiceScreen from '../screens/inventory/CreateSalesInvoiceScreen';
import InventoryReportScreen from '../screens/inventory/InventoryReportScreen';
import GstReportScreen from '../screens/inventory/GstReportScreen';
import BillingSettingsScreen from '../screens/inventory/BillingSettingsScreen';
import BusinessProfileOsScreen from '../screens/businessos/BusinessProfileOsScreen';
import BusinessSearchScreen from '../screens/businessos/BusinessSearchScreen';
import BusinessNetworkProfileScreen from '../screens/businessos/BusinessNetworkProfileScreen';
import BusinessLedgerScreen from '../screens/businessos/BusinessLedgerScreen';
import BusinessStockTransfersScreen from '../screens/businessos/BusinessStockTransfersScreen';
import BusinessPurchaseWorkflowScreen from '../screens/businessos/BusinessPurchaseWorkflowScreen';
import BusinessSalesPipelineScreen from '../screens/businessos/BusinessSalesPipelineScreen';
import BusinessTaxComplianceScreen from '../screens/businessos/BusinessTaxComplianceScreen';
import BusinessOsShellScreen from '../screens/businessos/BusinessOsShellScreen';
import BusinessAnalyticsScreen from '../screens/businessos/BusinessAnalyticsScreen';
import BusinessCustomersScreen from '../screens/businessos/BusinessCustomersScreen';
import BusinessDirectCatalogScreen from '../screens/businessos/BusinessDirectCatalogScreen';
import BusinessLogisticsScreen from '../screens/businessos/BusinessLogisticsScreen';
import BusinessPaymentsKhataScreen from '../screens/businessos/BusinessPaymentsKhataScreen';
import BusinessAutomationFeedbackScreen from '../screens/businessos/BusinessAutomationFeedbackScreen';
import BusinessNetworkWorkspaceScreen from '../screens/businessos/BusinessNetworkWorkspaceScreen';
import BusinessQuickBillingScreen from '../screens/businessos/BusinessQuickBillingScreen';
import BusinessProductFormScreen from '../screens/businessos/BusinessProductFormScreen';
import BusinessAccountingScreen from '../screens/businessos/BusinessAccountingScreen';
import BusinessProcurementScreen from '../screens/businessos/BusinessProcurementScreen';
import BusinessBatchManagementScreen from '../screens/businessos/BusinessBatchManagementScreen';
import BusinessStockCountScreen from '../screens/businessos/BusinessStockCountScreen';
import BusinessStockFieldsScreen from '../screens/businessos/BusinessStockFieldsScreen';
import BusinessDispatchScreen from '../screens/businessos/BusinessDispatchScreen';
import BusinessGrnVerifyScreen from '../screens/businessos/BusinessGrnVerifyScreen';
import BusinessOrderDetailScreen from '../screens/businessos/BusinessOrderDetailScreen';
import BusinessBillPreviewScreen from '../screens/businessos/BusinessBillPreviewScreen';
import BusinessReturnsScreen from '../screens/businessos/BusinessReturnsScreen';
import BusinessBranchesScreen from '../screens/businessos/BusinessBranchesScreen';
import DownloadReportScreen from '../screens/main/DownloadReportScreen';
import { loadAuthToken, authService } from '../services/api';
import { withMetaGuard } from '../components/MetaRouteGuard';

const GuardedTemplatesScreen = withMetaGuard(TemplatesScreen, 'WhatsApp Templates');
const GuardedTemplateSelectionScreen = withMetaGuard(TemplateSelectionScreen, 'WhatsApp Templates');
const GuardedTemplateVariablesScreen = withMetaGuard(TemplateVariablesScreen, 'WhatsApp Templates');
const GuardedConfirmSendTemplateScreen = withMetaGuard(ConfirmSendTemplateScreen, 'WhatsApp Templates');
const GuardedTemplateSuccessScreen = withMetaGuard(TemplateSuccessScreen, 'WhatsApp Templates');
const GuardedTemplateAnalyticsScreen = withMetaGuard(TemplateAnalyticsScreen, 'Template Analytics');
const GuardedBroadcastCampaignsScreen = withMetaGuard(BroadcastCampaignsScreen, 'Broadcast Campaigns');
const GuardedCampaignAnalyticsScreen = withMetaGuard(CampaignAnalyticsScreen, 'Campaign Analytics');
const GuardedAutomationDashboardScreen = withMetaGuard(AutomationDashboardScreen, 'Automation & Flows');
const GuardedCreateAutomationScreen = withMetaGuard(CreateAutomationScreen, 'Automation & Flows');
const GuardedAutomationFlowBuilderScreen = withMetaGuard(AutomationFlowBuilderScreen, 'Automation & Flows');
const GuardedAutomationNodeConfigScreen = withMetaGuard(AutomationNodeConfigScreen, 'Automation & Flows');
const GuardedPublishAutomationScreen = withMetaGuard(PublishAutomationScreen, 'Automation & Flows');
const GuardedAutomationSimulatorScreen = withMetaGuard(AutomationSimulatorScreen, 'Automation & Flows');
const GuardedApiManagementScreen = withMetaGuard(ApiManagementScreen, 'Meta WABA API');
const GuardedApiCredentialsScreen = withMetaGuard(ApiCredentialsScreen, 'Meta WABA API');
const GuardedWebhookSettingsScreen = withMetaGuard(WebhookSettingsScreen, 'Meta WABA API');
const GuardedSubscribedEventsScreen = withMetaGuard(SubscribedEventsScreen, 'Meta WABA API');
const GuardedPhoneNumberStatusScreen = withMetaGuard(PhoneNumberStatusScreen, 'Meta WABA API');
const GuardedWhatsAppTwoStepScreen = withMetaGuard(WhatsAppTwoStepScreen, 'Meta WABA API');

const Stack = createStackNavigator();

export default function RootNavigator() {
  const [isReady, setIsReady] = useState(false);
  const [initialRoute, setInitialRoute] = useState('Onboarding');

  useEffect(() => {
    let mounted = true;
    const initApp = async () => {
      const token = await loadAuthToken();
      if (mounted && token) {
        const me = await authService.getCurrentUser().catch(() => null);
        if (me && (me.isApproved === false || me.approvalStatus === 'PENDING')) {
          await authService.logout();
          if (mounted) setInitialRoute('Login');
          return;
        }
        if (mounted) setInitialRoute('MainTabs');
      }
    };
    initApp();

    // Show splash screen for 1.5 seconds on app start
    const timer = setTimeout(() => {
      if (mounted) setIsReady(true);
    }, 1500);
    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, []);

  if (!isReady) {
    return <SplashScreen />;
  }

  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName={initialRoute} screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Register" component={RegisterScreen} />
        <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        <Stack.Screen name="OtpVerification" component={OtpVerificationScreen} />
        <Stack.Screen name="PhoneVerifiedSuccess" component={PhoneVerifiedSuccessScreen} />
        <Stack.Screen name="MainTabs" component={BottomTabNavigator} />
        <Stack.Screen name="ChatDetail" component={ChatDetailScreen} />
        <Stack.Screen name="ContactCRM" component={ContactCrmScreen} />
        <Stack.Screen name="AddContact" component={AddContactScreen} />
        <Stack.Screen name="TemplateSelection" component={GuardedTemplateSelectionScreen} />
        <Stack.Screen name="BotMenu" component={BotMenuScreen} />
        <Stack.Screen name="CrmPipeline" component={CrmPipelineScreen} />
        <Stack.Screen name="Labels" component={LabelsScreen} />
        <Stack.Screen name="LabelDetails" component={LabelDetailsScreen} />
        <Stack.Screen name="EditLabel" component={EditLabelScreen} />
        <Stack.Screen name="AddLabel" component={AddLabelScreen} />
        <Stack.Screen name="CustomFields" component={CustomFieldsScreen} />
        <Stack.Screen name="CreateCustomField" component={CreateCustomFieldScreen} />
        <Stack.Screen name="EditCustomField" component={EditCustomFieldScreen} />
        <Stack.Screen name="QuickReplies" component={QuickRepliesScreen} />
        <Stack.Screen name="AddQuickReply" component={AddQuickReplyScreen} />
        <Stack.Screen name="EditQuickReply" component={EditQuickReplyScreen} />
        <Stack.Screen name="StatusScreen" component={StatusScreen} />
        <Stack.Screen name="Templates" component={GuardedTemplatesScreen} />
        <Stack.Screen name="BroadcastCampaigns" component={GuardedBroadcastCampaignsScreen} />
        <Stack.Screen name="CampaignDetail" component={CampaignDetailScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
        <Stack.Screen name="Profile" component={ProfileScreen} />
        <Stack.Screen name="BusinessProfile" component={BusinessProfileScreen} />
        <Stack.Screen name="PersonalInfo" component={PersonalInfoScreen} />
        <Stack.Screen name="ApiManagement" component={GuardedApiManagementScreen} />
        <Stack.Screen name="ApiStatus" component={ApiStatusScreen} />
        <Stack.Screen name="SecuritySettings" component={SecuritySettingsScreen} />
        <Stack.Screen name="NotificationsSettings" component={NotificationsSettingsScreen} />
        <Stack.Screen name="AnalyticsOverview" component={AnalyticsOverviewScreen} />
        <Stack.Screen name="ConversationalAnalytics" component={ConversationalAnalyticsScreen} />
        <Stack.Screen name="MessageAnalytics" component={MessageAnalyticsScreen} />
        <Stack.Screen name="TemplateAnalytics" component={GuardedTemplateAnalyticsScreen} />
        <Stack.Screen name="CampaignAnalytics" component={GuardedCampaignAnalyticsScreen} />
        <Stack.Screen name="GrowthOpportunity" component={GrowthOpportunityScreen} />
        <Stack.Screen name="WhatsAppPricing" component={WhatsAppPricingScreen} />
        <Stack.Screen name="TemplateVariables" component={GuardedTemplateVariablesScreen} />
        <Stack.Screen name="ConfirmSendTemplate" component={GuardedConfirmSendTemplateScreen} />
        <Stack.Screen name="TemplateSuccess" component={GuardedTemplateSuccessScreen} />
        <Stack.Screen name="ContactProfile" component={ContactProfileScreen} />
        <Stack.Screen name="EditContactProfile" component={EditContactProfileScreen} />
        <Stack.Screen name="ContactFullHistory" component={ContactFullHistoryScreen} />
        <Stack.Screen name="ManageLabelsModal" component={ManageLabelsModal} />
        <Stack.Screen name="UpdateLeadStatus" component={UpdateLeadStatusModal} />
        <Stack.Screen name="ArchivedChats" component={ArchivedChatsScreen} />
        <Stack.Screen name="WhatsAppConfig" component={WhatsAppConfigScreen} />
        <Stack.Screen name="ConnectionHealth" component={ConnectionHealthScreen} />
        <Stack.Screen name="ApiCredentials" component={GuardedApiCredentialsScreen} />
        <Stack.Screen name="WebhookSettings" component={GuardedWebhookSettingsScreen} />
        <Stack.Screen name="SubscribedEvents" component={GuardedSubscribedEventsScreen} />
        <Stack.Screen name="PhoneNumberStatus" component={GuardedPhoneNumberStatusScreen} />
        <Stack.Screen name="WhatsAppTwoStep" component={GuardedWhatsAppTwoStepScreen} />
        <Stack.Screen name="WhatsAppDisconnected" component={WhatsAppDisconnectedScreen} />
        <Stack.Screen name="ReconnectWhatsApp" component={ReconnectWhatsAppScreen} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        <Stack.Screen name="CommerceHub" component={CommerceHubScreen} />
        <Stack.Screen name="PaymentList" component={PaymentListScreen} />
        <Stack.Screen name="PaymentDetails" component={PaymentDetailsScreen} />
        <Stack.Screen name="AutomationDashboard" component={GuardedAutomationDashboardScreen} />
        <Stack.Screen name="CreateAutomation" component={GuardedCreateAutomationScreen} />
        <Stack.Screen name="AutomationFlowBuilder" component={GuardedAutomationFlowBuilderScreen} />
        <Stack.Screen name="AutomationNodeConfig" component={GuardedAutomationNodeConfigScreen} />
        <Stack.Screen name="PublishAutomation" component={GuardedPublishAutomationScreen} />
        <Stack.Screen name="AutomationSimulator" component={GuardedAutomationSimulatorScreen} />
        <Stack.Screen name="WelcomeNewUsers" component={WelcomeNewUsersScreen} />
        <Stack.Screen name="WelcomeMessageSettings" component={WelcomeMessageSettingsScreen} />
        <Stack.Screen name="SelectChatbotFlow" component={SelectChatbotFlowScreen} />
        <Stack.Screen name="WelcomeFlowPreview" component={WelcomeFlowPreviewScreen} />
        <Stack.Screen name="AwayMessageSettings" component={AwayMessageSettingsScreen} />
        <Stack.Screen name="FallbackMessageSettings" component={FallbackMessageSettingsScreen} />
        <Stack.Screen name="AutomationGlobalSettings" component={AutomationGlobalSettingsScreen} />
        <Stack.Screen name="CommerceCatalog" component={CommerceCatalogScreen} />
        <Stack.Screen name="Inventory" component={BusinessOsShellScreen} />
        <Stack.Screen name="LegacyInventory" component={InventoryScreen} />
        <Stack.Screen name="BusinessOsHub" component={BusinessOsHubScreen} />
        <Stack.Screen name="BusinessBillDetail" component={BusinessBillDetailScreen} />
        <Stack.Screen name="BusinessBranchDetail" component={BusinessBranchDetailScreen} />
        <Stack.Screen name="BusinessPartyDetail" component={BusinessPartyDetailScreen} />
        <Stack.Screen name="BusinessCatalogShare" component={BusinessCatalogShareScreen} />
        <Stack.Screen name="BusinessPulseAnalytics" component={BusinessPulseAnalyticsScreen} />
        <Stack.Screen name="BusinessStockAudit" component={BusinessStockAuditScreen} />
        <Stack.Screen name="BusinessNetworkDirectory" component={BusinessNetworkDirectoryScreen} />
        <Stack.Screen name="BillingInvoices" component={BillingInvoicesScreen} />
        <Stack.Screen name="ContactGroups" component={ContactGroupsScreen} />
        <Stack.Screen name="MediaLibrary" component={MediaLibraryScreen} />
        <Stack.Screen name="WhatsAppQr" component={WhatsAppQrScreen} />
        <Stack.Screen name="TeamPerformance" component={TeamPerformanceScreen} />
        <Stack.Screen name="SuppliersPurchases" component={SuppliersPurchasesScreen} />
        <Stack.Screen name="CategoriesCustomers" component={CategoriesCustomersScreen} />
        <Stack.Screen name="TeamManagement" component={TeamManagementScreen} />
        <Stack.Screen name="EntitiesBookings" component={EntitiesBookingsScreen} />
        <Stack.Screen name="WorkspaceSettings" component={WorkspaceSettingsScreen} />
        <Stack.Screen name="SubscriptionPlans" component={SubscriptionPlansScreen} />
        <Stack.Screen name="PlanBillingCenter" component={PlanBillingCenterScreen} />
        <Stack.Screen name="HelpSupport" component={HelpSupportScreen} />
        <Stack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} />
        <Stack.Screen name="TermsConditions" component={TermsConditionsScreen} />
        <Stack.Screen name="ProductDetails" component={ProductDetailsScreen} />
        <Stack.Screen name="AddProduct" component={AddProductScreen} />
        <Stack.Screen name="InventoryDetails" component={InventoryDetailsScreen} />
        <Stack.Screen name="StockAdjustment" component={StockAdjustmentScreen} />
        <Stack.Screen name="CreatePurchaseBill" component={CreatePurchaseBillScreen} />
        <Stack.Screen name="CreateSalesInvoice" component={CreateSalesInvoiceScreen} />
        <Stack.Screen name="InventoryReport" component={InventoryReportScreen} />
        <Stack.Screen name="GstReport" component={GstReportScreen} />
        <Stack.Screen name="BillingSettings" component={BillingSettingsScreen} />
        <Stack.Screen name="BusinessProfileOs" component={BusinessProfileOsScreen} />
        <Stack.Screen name="BusinessSearch" component={BusinessSearchScreen} />
        <Stack.Screen name="BusinessNetworkProfile" component={BusinessNetworkProfileScreen} />
        <Stack.Screen name="BusinessLedger" component={BusinessLedgerScreen} />
        <Stack.Screen name="BusinessStockTransfers" component={BusinessStockTransfersScreen} />
        <Stack.Screen name="BusinessPurchaseWorkflow" component={BusinessPurchaseWorkflowScreen} />
        <Stack.Screen name="BusinessSalesPipeline" component={BusinessSalesPipelineScreen} />
        <Stack.Screen name="BusinessTaxCompliance" component={BusinessTaxComplianceScreen} />
        <Stack.Screen name="BusinessOsShell" component={BusinessOsShellScreen} />
        <Stack.Screen name="BusinessAnalytics" component={BusinessAnalyticsScreen} />
        <Stack.Screen name="BusinessCustomers" component={BusinessCustomersScreen} />
        <Stack.Screen name="BusinessDirectCatalog" component={BusinessDirectCatalogScreen} />
        <Stack.Screen name="BusinessLogistics" component={BusinessLogisticsScreen} />
        <Stack.Screen name="BusinessPaymentsKhata" component={BusinessPaymentsKhataScreen} />
        <Stack.Screen name="BusinessAutomationFeedback" component={BusinessAutomationFeedbackScreen} />
        <Stack.Screen name="BusinessNetworkWorkspace" component={BusinessNetworkWorkspaceScreen} />
        <Stack.Screen name="BusinessQuickBilling" component={BusinessQuickBillingScreen} />
        <Stack.Screen name="BusinessProductForm" component={BusinessProductFormScreen} />
        <Stack.Screen name="BusinessAccounting" component={BusinessAccountingScreen} />
        <Stack.Screen name="BusinessProcurement" component={BusinessProcurementScreen} />
        <Stack.Screen name="BatchManagement" component={BusinessBatchManagementScreen} />
        <Stack.Screen name="StockCount" component={BusinessStockCountScreen} />
        <Stack.Screen name="StockFields" component={BusinessStockFieldsScreen} />
        <Stack.Screen name="BusinessDispatch" component={BusinessDispatchScreen} />
        <Stack.Screen name="BusinessGrnVerify" component={BusinessGrnVerifyScreen} />
        <Stack.Screen name="BusinessOrderDetail" component={BusinessOrderDetailScreen} />
        <Stack.Screen name="BusinessBillPreview" component={BusinessBillPreviewScreen} />
        <Stack.Screen name="BusinessReturns" component={BusinessReturnsScreen} />
        <Stack.Screen name="BusinessBranches" component={BusinessBranchesScreen} />
        <Stack.Screen name="DownloadReport" component={DownloadReportScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
