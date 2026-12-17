import { afterEach, describe, expect, it, mock } from "bun:test"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { RegisterForm } from "../src/components/RegisterForm"

afterEach(cleanup)

function registerForm(overrides: Partial<Parameters<typeof RegisterForm>[0]> = {}) {
  return (
    <RegisterForm
      username=""
      email=""
      password=""
      country="PT"
      accountType="BUYER"
      clubName=""
      clubSlug=""
      onUsernameChange={mock()}
      onEmailChange={mock()}
      onPasswordChange={mock()}
      onCountryChange={mock()}
      onAccountTypeChange={mock()}
      onClubNameChange={mock()}
      onClubSlugChange={mock()}
      onSubmit={mock()}
      loading={false}
      error={null}
      successMessage={null}
      {...overrides}
    />
  )
}

describe("RegisterForm account type", () => {
  it("lets the user choose the club / seller account type", async () => {
    const user = userEvent.setup()
    const onAccountTypeChange = mock()
    render(registerForm({ onAccountTypeChange }))

    await user.click(screen.getByRole("button", { name: "Club / Seller" }))

    expect(onAccountTypeChange).toHaveBeenCalledWith("CLUB")
  })

  it("shows the club details on a background that works in dark mode", () => {
    render(registerForm({ accountType: "CLUB" }))

    expect(screen.getByText("Club Details (Will be pending approval)")).toBeInTheDocument()
    const panel = screen.getByText("Club Details (Will be pending approval)").parentElement!

    expect(panel.className).toContain("bg-surface")
    expect(panel.className).not.toContain("bg-gray-50")
  })

  it("displays error, success status, and disables submit while loading", () => {
    render(
      registerForm({
        loading: true,
        error: "Email already exists",
        successMessage: "Account created!",
      })
    )

    expect(screen.getByRole("alert")).toHaveTextContent("Email already exists")
    expect(screen.getByRole("status")).toHaveTextContent("Account created!")
    expect(screen.getByRole("button", { name: "CREATING ACCOUNT..." })).toBeDisabled()
  })

  it("updates form fields, selects country, and submits", async () => {
    const user = userEvent.setup()
    const onUsernameChange = mock()
    const onEmailChange = mock()
    const onPasswordChange = mock()
    const onCountryChange = mock()
    const onClubNameChange = mock()
    const onClubSlugChange = mock()
    const onSubmit = mock((e) => e.preventDefault())

    render(
      registerForm({
        accountType: "CLUB",
        username: "clubuser",
        email: "club@feup.pt",
        password: "password123",
        country: "PT",
        clubName: "FC Porto",
        clubSlug: "fc-porto",
        onUsernameChange,
        onEmailChange,
        onPasswordChange,
        onCountryChange,
        onClubNameChange,
        onClubSlugChange,
        onSubmit,
      })
    )

    await user.type(screen.getByLabelText("Username"), "1")
    await user.type(screen.getByLabelText("Email"), "m")
    await user.type(screen.getByLabelText("Password (min 8 characters)"), "z")
    await user.selectOptions(screen.getByLabelText("Country"), "ES")
    await user.type(screen.getByLabelText("Club Name"), "x")
    await user.type(screen.getByLabelText("Club Slug (URL identifier)"), "y")

    expect(onUsernameChange).toHaveBeenCalled()
    expect(onEmailChange).toHaveBeenCalled()
    expect(onPasswordChange).toHaveBeenCalled()
    expect(onCountryChange).toHaveBeenCalledWith("ES")
    expect(onClubNameChange).toHaveBeenCalled()
    expect(onClubSlugChange).toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: "CREATE ACCOUNT" }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })
})
