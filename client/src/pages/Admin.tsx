import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Settings, Users, Globe, BookOpen, Loader2, RefreshCw, Lock, LogOut } from "lucide-react";
import type { AdminSettings } from "@shared/schema";

const loginFormSchema = z.object({
  username: z.string().email("Please enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormData = z.infer<typeof loginFormSchema>;

const adminSettingsFormSchema = z.object({
  gameMode: z.enum(["general_knowledge", "screen_scrape"]),
  minPlayers: z.coerce.number().min(1).max(10),
  maxPlayers: z.coerce.number().min(1).max(20),
  scrapeUrl: z.string().url().optional().or(z.literal("")),
  scrapeCompanyName: z.string().optional(),
}).refine((data) => data.minPlayers <= data.maxPlayers, {
  message: "Minimum players cannot exceed maximum players",
  path: ["minPlayers"],
});

type AdminSettingsFormData = z.infer<typeof adminSettingsFormSchema>;

function LoginForm({ onLogin }: { onLogin: () => void }) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  
  const form = useForm<LoginFormData>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      username: "",
      password: "",
    },
  });

  const onSubmit = async (data: LoginFormData) => {
    setIsLoading(true);
    try {
      const response = await apiRequest("POST", "/api/admin/login", data);
      const result = await response.json();
      
      if (result.success) {
        sessionStorage.setItem("adminToken", result.token);
        toast({
          title: "Login Successful",
          description: "Welcome to the Admin Console",
        });
        onLogin();
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "Invalid credentials";
      toast({
        title: "Login Failed",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-4">
            <Lock className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-2xl font-bold font-['Space_Grotesk']">Admin Login</CardTitle>
          <CardDescription>Enter your credentials to access the admin console</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="username"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        placeholder="admin@example.com"
                        {...field}
                        data-testid="input-admin-email"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <Input
                        type="password"
                        placeholder="Enter your password"
                        {...field}
                        data-testid="input-admin-password"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button
                type="submit"
                className="w-full"
                disabled={isLoading}
                data-testid="button-admin-login"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Logging in...
                  </>
                ) : (
                  "Login"
                )}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}

function AdminConsole({ onLogout }: { onLogout: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const { data: settings, isLoading, refetch } = useQuery<AdminSettings>({
    queryKey: ["/api/admin/settings"],
  });

  const { data: status, refetch: refetchStatus } = useQuery<{
    phase: string;
    playerCount: number;
    settings: AdminSettings;
  }>({
    queryKey: ["/api/admin/status"],
    refetchInterval: 5000,
  });

  const form = useForm<AdminSettingsFormData>({
    resolver: zodResolver(adminSettingsFormSchema),
    defaultValues: {
      gameMode: "general_knowledge",
      minPlayers: 2,
      maxPlayers: 4,
      scrapeUrl: "",
      scrapeCompanyName: "",
    },
  });

  useEffect(() => {
    if (settings) {
      form.reset({
        gameMode: settings.gameMode,
        minPlayers: settings.minPlayers,
        maxPlayers: settings.maxPlayers,
        scrapeUrl: settings.scrapeUrl || "",
        scrapeCompanyName: settings.scrapeCompanyName || "",
      });
    }
  }, [settings, form]);

  const updateMutation = useMutation({
    mutationFn: async (data: AdminSettingsFormData) => {
      const payload: Partial<AdminSettings> = {
        gameMode: data.gameMode,
        minPlayers: data.minPlayers,
        maxPlayers: data.maxPlayers,
      };
      
      if (data.gameMode === "screen_scrape") {
        payload.scrapeUrl = data.scrapeUrl || undefined;
        payload.scrapeCompanyName = data.scrapeCompanyName || undefined;
      }
      
      return apiRequest("PUT", "/api/admin/settings", payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/settings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/status"] });
      toast({
        title: "Settings Updated",
        description: "Game settings have been saved and broadcast to all players.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update settings",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: AdminSettingsFormData) => {
    updateMutation.mutate(data);
  };

  const gameMode = form.watch("gameMode");

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight font-['Space_Grotesk']">Admin Console</h1>
            <p className="text-muted-foreground">Configure game settings for all players</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                refetch();
                refetchStatus();
              }}
              data-testid="button-refresh"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onLogout}
              data-testid="button-logout"
            >
              <LogOut className="h-4 w-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>

        {status && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <Settings className="h-5 w-5" />
                Game Status
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-4 text-center">
                <div className="p-4 rounded-lg bg-muted">
                  <p className="text-2xl font-bold">{status.phase}</p>
                  <p className="text-sm text-muted-foreground">Current Phase</p>
                </div>
                <div className="p-4 rounded-lg bg-muted">
                  <p className="text-2xl font-bold">{status.playerCount}</p>
                  <p className="text-sm text-muted-foreground">Players Connected</p>
                </div>
                <div className="p-4 rounded-lg bg-muted">
                  <p className="text-2xl font-bold capitalize">{status.settings.gameMode.replace("_", " ")}</p>
                  <p className="text-sm text-muted-foreground">Game Mode</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Player Settings
                </CardTitle>
                <CardDescription>
                  Configure how many players can join the game
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="minPlayers"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Minimum Players</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min={1}
                            max={10}
                            {...field}
                            data-testid="input-min-players"
                          />
                        </FormControl>
                        <FormDescription>Game starts when this many players join</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="maxPlayers"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Maximum Players</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min={1}
                            max={20}
                            {...field}
                            data-testid="input-max-players"
                          />
                        </FormControl>
                        <FormDescription>No more players can join after this</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5" />
                  Game Mode
                </CardTitle>
                <CardDescription>
                  Choose how questions are generated
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="gameMode"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <RadioGroup
                          onValueChange={field.onChange}
                          value={field.value}
                          className="grid grid-cols-1 gap-4"
                        >
                          <div className="flex items-start space-x-3 p-4 rounded-lg border hover-elevate cursor-pointer">
                            <RadioGroupItem value="general_knowledge" id="general_knowledge" data-testid="radio-general-knowledge" />
                            <div className="flex-1">
                              <Label htmlFor="general_knowledge" className="text-base font-medium cursor-pointer">
                                General Knowledge
                              </Label>
                              <p className="text-sm text-muted-foreground mt-1">
                                Questions from various topics like technology, sports, entertainment, history, and more. Uses pre-cached trivia database.
                              </p>
                            </div>
                          </div>
                          <div className="flex items-start space-x-3 p-4 rounded-lg border hover-elevate cursor-pointer">
                            <RadioGroupItem value="screen_scrape" id="screen_scrape" data-testid="radio-screen-scrape" />
                            <div className="flex-1">
                              <Label htmlFor="screen_scrape" className="text-base font-medium cursor-pointer flex items-center gap-2">
                                <Globe className="h-4 w-4" />
                                Screen Scrape
                              </Label>
                              <p className="text-sm text-muted-foreground mt-1">
                                Generate questions from any website. Perfect for company training, educational content, or custom quizzes.
                              </p>
                            </div>
                          </div>
                        </RadioGroup>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {gameMode === "screen_scrape" && (
                  <div className="space-y-4 pt-4 border-t">
                    <FormField
                      control={form.control}
                      name="scrapeUrl"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Website URL</FormLabel>
                          <FormControl>
                            <Input
                              type="url"
                              placeholder="https://example.com/about"
                              {...field}
                              data-testid="input-scrape-url"
                            />
                          </FormControl>
                          <FormDescription>
                            Enter the URL of the website to generate questions from
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="scrapeCompanyName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Company/Topic Name (Optional)</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="e.g., Acme Corporation"
                              {...field}
                              data-testid="input-company-name"
                            />
                          </FormControl>
                          <FormDescription>
                            Helps generate better questions by providing context
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="flex justify-end gap-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => form.reset()}
                data-testid="button-reset"
              >
                Reset
              </Button>
              <Button
                type="submit"
                disabled={updateMutation.isPending}
                data-testid="button-save-settings"
              >
                {updateMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Settings"
                )}
              </Button>
            </div>
          </form>
        </Form>
      </div>
    </div>
  );
}

export default function Admin() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    const token = sessionStorage.getItem("adminToken");
    if (token) {
      setIsAuthenticated(true);
    }
  }, []);

  const handleLogin = () => {
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    sessionStorage.removeItem("adminToken");
    setIsAuthenticated(false);
  };

  if (!isAuthenticated) {
    return <LoginForm onLogin={handleLogin} />;
  }

  return <AdminConsole onLogout={handleLogout} />;
}
