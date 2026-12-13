@must-fail
Feature: Assertions that must fail
  Each scenario asserts what the test site is not; tests/check-must-fail.js checks that its last step fails with the
  message its description announces, and a hint. They only read the site.

  Scenario: An access the person does not have
    Fails with: The person "appuser@example.com" has the access "End user: Basic", not "Creator"
    Given I am a logged in user with the "administrator" user
    When I open the people of the workspace
    Then the person "appuser" should have the access "Creator"

  Scenario: An app the workspace home does not list
    Fails with: The workspace home does not list the app "Invoices"; it lists the apps "Orders"
    Given I am a logged in user with the "creator" user
    When I go to the workspace home
    Then the workspace home should list the app "Invoices"

  Scenario: A creator who could invite people
    Fails with: The side bar does not offer "Invite users"
    Given I am a logged in user with the "creator" user
    When I go to the workspace home
    Then the side bar should offer "Invite users"

  Scenario: A wrong refusal of the sign-in form
    Fails with: The login was not refused with "Your account is locked"; the form says "Incorrect password"
    Given I am not logged in
    When I log in as "nobody@example.com" with the password "not-the-right-one"
    Then the login should be refused with "Your account is locked"

  Scenario: A notification the app did not show
    Fails with: The app did not show the notification "Goodbye Webship"; it showed "Hello Webship"
    Given I am a logged in user with the "appuser" user
    And I am using the app "Orders"
    When I fill in the app field "Customer name" with "Webship"
    And I press the app button "Say hello"
    Then the app should show the notification "Goodbye Webship"

  Scenario: A row the table does not have
    Fails with: The app table shows no row with "Delta Parts"; its rows are
    Given I am a logged in user with the "appuser" user
    And I am using the app "Orders"
    Then the app table should show a row with "Delta Parts"

  Scenario: A column in another order
    Fails with: The app table column "Customer" reads "Alpha Books, Beta Foods, Gamma Tools", not "Gamma Tools, Beta Foods, Alpha Books"
    Given I am a logged in user with the "appuser" user
    And I am using the app "Orders"
    Then the app table column "Customer" should read "Gamma Tools, Beta Foods, Alpha Books"

  Scenario: A page of a role the user has not
    Fails with: The app's navigation does not offer "Manage"; it offers "Home", "About"
    Given I am a logged in user with the "appuser" user
    And I am using the app "Orders"
    Then the app navigation should offer "Manage"

  Scenario: A setting the component has not
    Fails with: The selected component has no setting "Colour of the moon"
    Given I am a logged in user with the "creator" user
    When I edit the app "Orders"
    Then the "Colour of the moon" setting should be "blue"

  Scenario: A component the panel does not offer
    Fails with: The components panel offers no "Spaceship"
    Given I am a logged in user with the "creator" user
    When I edit the app "Orders"
    And I add the "Spaceship" component to the screen
