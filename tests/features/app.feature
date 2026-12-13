@app
Feature: A published app
  The test app "Orders", published: its form, a binding, a notification, a picker, its table of orders, a dialog, its
  pages, the navigation of a role, and the apps portal of an App user. The suite only reads the app's data.

  Background:
    Given I am a logged in user with the "appuser" user

  Scenario: A user greets a customer
    Given I am using the app "Orders"
    When I fill in the app field "Customer name" with "Webship"
    Then the app field "Customer name" should contain "Webship"
    When I press the app button "Say hello"
    Then the app should show the notification "Hello Webship"
    And the app should not show the notification "Hello Nobody"

  Scenario: A choice shows through its binding
    Given I am using the app "Orders"
    Then the app picker "Status" should show "Choose a status"
    When I choose "Shipped" in the app picker "Status"
    Then the app picker "Status" should show "Shipped"
    And the app should show the text "Status chosen: Shipped"

  Scenario: The table of orders
    Given I am using the app "Orders"
    Then the app table should show 3 rows
    And the app table should show a row with "Beta Foods"
    And the app table should not show a row with "Delta Parts"
    And the app table column "Customer" should read "Alpha Books, Beta Foods, Gamma Tools"
    And the app table column "Status" should read "New, Shipped, New"

  Scenario: A dialog opens and closes
    Given I am using the app "Orders"
    When I press the app button "Open details"
    Then the app should show the dialog "Order details"
    When I close the app dialog
    Then the app should not show the dialog "Order details"

  Scenario: The pages of the app, and a page of a role the user has not
    Given I am using the app "Orders"
    When I go to the app page "About"
    Then the app page "/about" should be open
    And the app should show the text "A test app of the step pack."
    And the app navigation should offer "Home"
    And the app navigation should not offer "Manage"
    When I open the app page at "/manage"
    Then the app page "/" should be open
    And the app should not show the text "Manage orders"

  Scenario: A creator sees the page of the Admin role
    Given I am a logged in user with the "creator" user
    And I am using the app "Orders"
    Then the app navigation should offer "Manage"
    When I go to the app page "Manage"
    Then the app should show the text "Manage orders"

  Scenario: The apps portal of an App user
    When I open the apps portal
    Then the apps portal should list "Orders"
    When I open the app "Orders" from the portal
    Then the app should show the text "Webship Orders"
    And the account menu should offer "Go to portal"
